package iplookup

import (
	"context"
	"testing"
)

func TestLanguageSetting(t *testing.T) {
	cases := []struct {
		name    string
		options map[string]any
		want    string
	}{
		{"默认 cn", map[string]any{}, "CN"},
		{"显式 en", map[string]any{"language": "en"}, "EN"},
		{"大小写归一", map[string]any{"language": "CN"}, "CN"},
		{"空值回落默认", map[string]any{"language": ""}, "CN"},
		{"非字符串回落默认", map[string]any{"language": 42}, "CN"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := languageSetting(tc.options); got != tc.want {
				t.Fatalf("languageSetting(%v) = %q, want %q", tc.options, got, tc.want)
			}
		})
	}
}

func TestDNSEndpoint(t *testing.T) {
	cases := []struct {
		name      string
		server    string
		transport string
		endpoint  string
		wantErr   bool
	}{
		{"空值报错", "", "", "", true},
		{"无端口按 53", "223.5.5.5", "udp", "223.5.5.5:53", false},
		{"自定义端口仍按 53", "1.2.3.4:5353", "udp", "1.2.3.4:5353", false},
		{"853 走 DoT", "dns.alidns.com:853", "tcp-tls", "dns.alidns.com:853", false},
		{"裸 IPv6 补 53 端口", "2606:4700:4700::1111", "udp", "[2606:4700:4700::1111]:53", false},
		{"带括号 IPv6 DoT", "[2606:4700:4700::1111]:853", "tcp-tls", "[2606:4700:4700::1111]:853", false},
		{"https 走 DoH", "https://dns.alidns.com/dns-query", "doh", "https://dns.alidns.com/dns-query", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			transport, endpoint, err := dnsEndpoint(tc.server)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("dnsEndpoint(%q) 期望报错，实际返回 %q %q", tc.server, transport, endpoint)
				}
				return
			}
			if err != nil {
				t.Fatalf("dnsEndpoint(%q) 报错: %v", tc.server, err)
			}
			if transport != tc.transport || endpoint != tc.endpoint {
				t.Fatalf("dnsEndpoint(%q) = (%q, %q), want (%q, %q)",
					tc.server, transport, endpoint, tc.transport, tc.endpoint)
			}
		})
	}
}

func TestJoinHostPort(t *testing.T) {
	cases := []struct {
		server string
		port   string
		want   string
	}{
		{"223.5.5.5", "53", "223.5.5.5:53"},
		{"dns.alidns.com", "853", "dns.alidns.com:853"},
		{"1.2.3.4:5353", "53", "1.2.3.4:5353"},
		{"2606:4700:4700::1111", "53", "[2606:4700:4700::1111]:53"},
		{"[::1]:8853", "53", "[::1]:8853"},
	}
	for _, tc := range cases {
		if got := joinHostPort(tc.server, tc.port); got != tc.want {
			t.Fatalf("joinHostPort(%q, %q) = %q, want %q", tc.server, tc.port, got, tc.want)
		}
	}
}

func TestFetchRemoteSHA(t *testing.T) {
	_, err := fetchRemoteSHA(context.Background())
	if err == nil {
		t.Skip("需要外网，跳过远端测试")
	}
}

func TestResultFromInfo(t *testing.T) {
	cases := []struct {
		name string
		addr string
		info map[string]string
		want lookupResult
	}{
		{"标准字段", "1.2.3.4", map[string]string{"country_name": "中国", "region_name": "江苏", "city_name": "南京"},
			lookupResult{IP: "1.2.3.4", Country: "中国", Region: "江苏", City: "南京"}},
		{"行政区码", "1.2.3.4", map[string]string{"country_name": "中国", "china_admin_code": "140100"},
			lookupResult{IP: "1.2.3.4", Country: "中国", AdminCode: "140100"}},
		{"相邻同值保留", "1.2.3.4", map[string]string{"country_name": "GOOGLE.COM", "region_name": "GOOGLE.COM"},
			lookupResult{IP: "1.2.3.4", Country: "GOOGLE.COM", Region: "GOOGLE.COM"}},
		{"忽略空白", "1.2.3.4", map[string]string{"country_name": "  中国  ", "city_name": " "},
			lookupResult{IP: "1.2.3.4", Country: "中国"}},
		{"空信息", "1.2.3.4", nil, lookupResult{IP: "1.2.3.4"}},
		{"附带经纬度", "1.2.3.4", map[string]string{"latitude": "39.904217", "longitude": "116.407396"},
			lookupResult{IP: "1.2.3.4", Latitude: "39.904217", Longitude: "116.407396"}},
		{"经纬度 0,0 忽略", "1.2.3.4", map[string]string{"latitude": "0", "longitude": "0"},
			lookupResult{IP: "1.2.3.4"}},
		{"缺失经度忽略纬度", "1.2.3.4", map[string]string{"latitude": "39.9"},
			lookupResult{IP: "1.2.3.4"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := resultFromInfo(tc.addr, tc.info); got != tc.want {
				t.Fatalf("resultFromInfo(%q, %v) = %+v, want %+v", tc.addr, tc.info, got, tc.want)
			}
		})
	}
}

func TestLookupEmptyInput(t *testing.T) {
	if _, err := lookup(context.Background(), "  ", DefaultSettings()); err == nil {
		t.Fatal("空输入应报错")
	}
}
