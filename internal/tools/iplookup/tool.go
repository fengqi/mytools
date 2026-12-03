// Package iplookup queries IPv4/IPv6 addresses (and domains) against the
// ipip.net city ipdb database, with a manually updatable database file.
package iplookup

import (
	"context"
	"encoding/json"
	"fmt"
	"net"
	"strings"

	"mytools/internal/tools"
)

type tool struct{}

// New returns the IP lookup tool.
func New() tools.Tool {
	return tool{}
}

func init() {
	tools.Register(New())
}

func (tool) Meta() tools.Meta {
	return tools.Meta{
		ID:          "ip-lookup",
		Title:       "IP 查询",
		Description: "查询 IPv4/IPv6/域名归属地，支持 53/DoT/DoH 自定义 DNS，IP 库可手动更新",
		Category:    "dev",
		Icon:        "🌐",
		Color:       "blue",
		Implemented: true,
	}
}

func (tool) Run(ctx context.Context, req tools.Request) (tools.Response, error) {
	switch req.Action {
	case "lookup":
		return lookup(ctx, req.Text, req.Options)
	case "update":
		return updateDatabase(ctx)
	case "testDns":
		return testDNS(ctx, req.Options)
	case "dbInfo":
		return databaseInfo()
	default:
		return tools.Response{}, fmt.Errorf("不支持的操作 %q", req.Action)
	}
}

// dnsTestHost is the name resolved when testing a custom DNS server.
const dnsTestHost = "www.baidu.com"

func testDNS(ctx context.Context, options map[string]any) (tools.Response, error) {
	if dnsServerSetting(options) == "" {
		return tools.Response{}, fmt.Errorf("请先填写 DNS 服务器")
	}
	resolve, err := resolverFromOptions(ctx, options)
	if err != nil {
		return tools.Response{}, err
	}

	ips, err := resolve(ctx, dnsTestHost)
	if err != nil {
		return tools.Response{}, fmt.Errorf("DNS 测试失败: %w", err)
	}
	if len(ips) == 0 {
		return tools.Response{}, fmt.Errorf("DNS 测试失败: %s 没有解析记录", dnsTestHost)
	}

	parts := make([]string, 0, len(ips))
	for _, ip := range ips {
		parts = append(parts, ip.String())
	}
	return tools.Response{Text: strings.Join(parts, ", ")}, nil
}

// lookupResult is one resolved address with its ipdb fields; empty fields
// are omitted from the JSON so the UI can skip them.
type lookupResult struct {
	IP        string `json:"ip,omitempty"`
	Country   string `json:"country,omitempty"`
	Region    string `json:"region,omitempty"`
	City      string `json:"city,omitempty"`
	AdminCode string `json:"adminCode,omitempty"`
	Owner     string `json:"owner,omitempty"`
	ISP       string `json:"isp,omitempty"`
	Latitude  string `json:"latitude,omitempty"`
	Longitude string `json:"longitude,omitempty"`
}

type lookupOutput struct {
	Input   string         `json:"input"`
	Results []lookupResult `json:"results"`
}

// lookup queries a single IP or domain. Domains resolve through the
// configured DNS and produce one result per resolved address.
func lookup(ctx context.Context, text string, options map[string]any) (tools.Response, error) {
	line := strings.TrimSpace(text)
	if line == "" {
		return tools.Response{}, fmt.Errorf("请输入要查询的 IP 或域名")
	}

	language := languageSetting(options)
	city, err := loadCity()
	if err != nil {
		return tools.Response{}, err
	}

	var addrs []string
	if ip := net.ParseIP(line); ip != nil {
		addrs = []string{line}
	} else {
		resolve, err := resolverFromOptions(ctx, options)
		if err != nil {
			return tools.Response{}, err
		}
		addrs, err = resolveHost(ctx, resolve, line)
		if err != nil {
			return tools.Response{}, err
		}
	}

	out := lookupOutput{Input: line}
	for _, addr := range addrs {
		info, err := city.FindMap(addr, language)
		if err != nil {
			return tools.Response{}, fmt.Errorf("查询 %s 失败: %w", addr, err)
		}
		out.Results = append(out.Results, resultFromInfo(addr, info))
	}

	data, err := json.Marshal(out)
	if err != nil {
		return tools.Response{}, err
	}
	return tools.Response{Text: string(data)}, nil
}

func resolveHost(ctx context.Context, resolve resolverFunc, name string) ([]string, error) {
	ips, err := resolve(ctx, name)
	if err != nil {
		return nil, fmt.Errorf("解析 %q 失败: %w", name, err)
	}
	if len(ips) == 0 {
		return nil, fmt.Errorf("%q 没有解析到 A/AAAA 记录", name)
	}
	addrs := make([]string, 0, len(ips))
	for _, ip := range ips {
		addrs = append(addrs, ip.String())
	}
	return addrs, nil
}

func resultFromInfo(addr string, info map[string]string) lookupResult {
	result := lookupResult{
		IP:        addr,
		Country:   strings.TrimSpace(info["country_name"]),
		Region:    strings.TrimSpace(info["region_name"]),
		City:      strings.TrimSpace(info["city_name"]),
		AdminCode: strings.TrimSpace(info["china_admin_code"]),
		Owner:     strings.TrimSpace(info["owner_domain"]),
		ISP:       strings.TrimSpace(info["isp_domain"]),
	}
	// (0, 0) is the database's placeholder for "no location".
	lat, lng := strings.TrimSpace(info["latitude"]), strings.TrimSpace(info["longitude"])
	if lat != "" && lng != "" && !(lat == "0" && lng == "0") {
		result.Latitude, result.Longitude = lat, lng
	}
	return result
}
