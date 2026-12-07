package portlookup

import (
	"strings"
	"testing"

	"mytools/internal/tools"
)

func TestMeta(t *testing.T) {
	meta := New().Meta()
	if meta.ID != "port-lookup" || !meta.Implemented {
		t.Fatalf("unexpected meta: %+v", meta)
	}
}

func TestSplitName(t *testing.T) {
	cases := []struct {
		name    string
		address string
		port    int
	}{
		{"127.0.0.1:17788", "127.0.0.1", 17788},
		{"*:5353", "*", 5353},
		{"[::1]:9999", "::1", 9999},
		{"[fe80::1%en0]:546", "fe80::1%en0", 546},
		{"*:*", "", 0},
		{"1.2.3.4:53->5.6.7.8:1234", "", 0},
		{"no-port", "", 0},
	}
	for _, item := range cases {
		address, port := splitName(item.name)
		if address != item.address || port != item.port {
			t.Errorf("splitName(%q) = (%q, %d), want (%q, %d)", item.name, address, port, item.address, item.port)
		}
	}
}

func TestParseLsof(t *testing.T) {
	output := strings.Join([]string{
		"p678",
		"crapportd",
		"f11",
		"PTCP",
		"n*:55146",
		"TST=LISTEN",
		"TQR=0",
		"f12", // 同进程同端口的重复条目，应去重
		"PTCP",
		"n*:55146",
		"TST=LISTEN",
		"p853",
		"chaproxy man", // 命令名含空格
		"f3",
		"PTCP",
		"n127.0.0.1:9999",
		"TST=LISTEN",
		"p12027",
		"cElectron",
		"f52",
		"PTCP",
		"n127.0.0.1:17788",
		"TST=ESTABLISHED", // 非监听状态，应过滤
		"p715",
		"cidentityservicesd",
		"f7",
		"PUDP",
		"n*:*", // 未绑定端口，应过滤
		"f18",
		"PUDP",
		"n*:5353",
		"p900",
		// 缺 c 字段的进程集不应沿用上个进程名
		"f4",
		"PUDP",
		"n10.0.0.2:5353->10.0.0.1:53", // 已连接 UDP，应过滤
		"p901",
		"cproc6",
		"f5",
		"PUDP",
		"n[::1]:546",
	}, "\n")

	entries := parseLsof(output)
	want := []entry{
		{Protocol: "TCP", Address: "127.0.0.1", Port: 9999, Process: "haproxy man", PID: 853},
		{Protocol: "TCP", Address: "*", Port: 55146, Process: "rapportd", PID: 678},
		{Protocol: "UDP", Address: "::1", Port: 546, Process: "proc6", PID: 901},
		{Protocol: "UDP", Address: "*", Port: 5353, Process: "identityservicesd", PID: 715},
	}
	if len(entries) != len(want) {
		t.Fatalf("got %d entries, want %d: %+v", len(entries), len(want), entries)
	}
	for i, item := range entries {
		if item != want[i] {
			t.Errorf("entry %d = %+v, want %+v", i, item, want[i])
		}
	}
}

func TestParseLsofEmpty(t *testing.T) {
	if entries := parseLsof(""); len(entries) != 0 {
		t.Fatalf("expected no entries, got %+v", entries)
	}
}

func TestRunRejectsUnknownAction(t *testing.T) {
	_, err := New().Run(t.Context(), tools.Request{Action: "nope"})
	if err == nil {
		t.Fatal("expected error for unknown action")
	}
}
