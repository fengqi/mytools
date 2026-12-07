// Package portlookup lists listening TCP sockets and bound UDP sockets
// with the owning process, using lsof's machine-readable output.
package portlookup

import (
	"context"
	"encoding/json"
	"fmt"
	"os/exec"
	"sort"
	"strconv"
	"strings"

	"mytools/internal/tools"
)

type tool struct{}

// New returns the port lookup tool.
func New() tools.Tool {
	return tool{}
}

func init() {
	tools.Register(New())
}

func (tool) Meta() tools.Meta {
	return tools.Meta{
		ID:          "port-lookup",
		Title:       "端口占用",
		Description: "查看当前系统监听的 TCP/UDP 端口及占用进程，支持自动刷新",
		Category:    "dev",
		Icon:        "🔌",
		Color:       "blue",
		Implemented: true,
	}
}

func (tool) Run(ctx context.Context, req tools.Request) (tools.Response, error) {
	switch req.Action {
	case "list":
		return list(ctx)
	default:
		return tools.Response{}, fmt.Errorf("不支持的操作 %q", req.Action)
	}
}

// entry is one listening socket in the response list.
type entry struct {
	Protocol string `json:"protocol"`
	Address  string `json:"address"`
	Port     int    `json:"port"`
	Process  string `json:"process,omitempty"`
	PID      int    `json:"pid,omitempty"`
	state    string
}

func list(ctx context.Context) (tools.Response, error) {
	if _, err := exec.LookPath("lsof"); err != nil {
		return tools.Response{}, fmt.Errorf("未找到 lsof 命令，无法查询端口")
	}
	// -F 逐字段输出，每字段一行，命令名含空格也不影响解析。
	output, err := exec.CommandContext(ctx, "lsof", "-nP", "-i", "-F", "pcPTn").Output()
	if err != nil && len(output) == 0 {
		return tools.Response{}, fmt.Errorf("执行 lsof 失败: %w", err)
	}
	entries := parseLsof(string(output))
	data, err := json.Marshal(map[string]any{"entries": entries})
	if err != nil {
		return tools.Response{}, err
	}
	return tools.Response{Text: string(data)}, nil
}

// parseLsof converts `lsof -F pcPTn` output into filtered, deduplicated and
// sorted entries: TCP keeps only LISTEN sockets; UDP has no listen state, so
// bound sockets without a connected peer count as occupied ports.
func parseLsof(output string) []entry {
	var raw []entry
	pid := 0
	process := ""
	var current *entry
	flush := func() {
		if current != nil {
			raw = append(raw, *current)
			current = nil
		}
	}
	for _, line := range strings.Split(output, "\n") {
		if line == "" {
			continue
		}
		value := line[1:]
		switch line[0] {
		case 'p':
			flush()
			// 进程集从 p 行开始，命令行必须重置，避免缺 c 字段时沿用上个进程。
			pid, _ = strconv.Atoi(value)
			process = ""
		case 'c':
			process = value
		case 'P':
			flush()
			if value == "TCP" || value == "UDP" {
				current = &entry{Protocol: value, Process: process, PID: pid}
			}
		case 'n':
			if current != nil {
				address, port := splitName(value)
				current.Address, current.Port = address, port
			}
		case 'T':
			// TST= 是套接字状态，TQR/TQS 等计数字段忽略。
			if current != nil && strings.HasPrefix(line, "TST=") {
				current.state = value[3:]
			}
		}
	}
	flush()

	seen := make(map[string]bool, len(raw))
	entries := make([]entry, 0, len(raw))
	for _, item := range raw {
		if item.Protocol == "TCP" && item.state != "LISTEN" {
			continue
		}
		if item.Port <= 0 {
			continue
		}
		key := item.Protocol + "|" + item.Address + "|" + strconv.Itoa(item.Port) + "|" + item.Process + "|" + strconv.Itoa(item.PID)
		if seen[key] {
			continue
		}
		seen[key] = true
		item.state = ""
		entries = append(entries, item)
	}
	sort.Slice(entries, func(i, j int) bool {
		a, b := entries[i], entries[j]
		if a.Protocol != b.Protocol {
			return a.Protocol == "TCP"
		}
		if a.Port != b.Port {
			return a.Port < b.Port
		}
		if a.Address != b.Address {
			return a.Address < b.Address
		}
		return a.Process < b.Process
	})
	return entries
}

// splitName parses an lsof socket name like "127.0.0.1:17788", "[::1]:5353"
// or "*:5353" into the local address and port. Connected names
// ("a:p->b:q") and names without a positive port (e.g. "*:*") are rejected
// with a zero port.
func splitName(name string) (string, int) {
	if strings.Contains(name, "->") {
		return "", 0
	}
	index := strings.LastIndex(name, ":")
	if index < 0 {
		return "", 0
	}
	port, err := strconv.Atoi(name[index+1:])
	if err != nil || port <= 0 {
		return "", 0
	}
	host := strings.TrimSuffix(strings.TrimPrefix(name[:index], "["), "]")
	if host == "" {
		host = "*"
	}
	return host, port
}
