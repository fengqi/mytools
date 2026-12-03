package iplookup

import (
	"bytes"
	"context"
	"crypto/tls"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/miekg/dns"
)

const (
	dohContentType = "application/dns-message"

	queryTimeout = 10 * time.Second
)

// resolverFunc resolves a hostname to its A/AAAA addresses.
type resolverFunc func(ctx context.Context, name string) ([]net.IP, error)

// dnsEndpoint auto-detects the transport from the server string:
// https://… → DoH, host:853 → DoT, everything else → plain DNS on port 53.
func dnsEndpoint(server string) (transport string, endpoint string, err error) {
	server = strings.TrimSpace(server)
	if server == "" {
		return "", "", fmt.Errorf("未填写 DNS 服务器")
	}
	if strings.HasPrefix(server, "https://") {
		return "doh", server, nil
	}

	host, port, splitErr := net.SplitHostPort(server)
	if splitErr != nil {
		host, port = server, "53"
	}
	if port == "" {
		port = "53"
	}
	if host == "" {
		return "", "", fmt.Errorf("DNS 服务器无效: %q", server)
	}
	if port == "853" {
		return "tcp-tls", joinHostPort(host, port), nil
	}
	return "udp", joinHostPort(host, port), nil
}

// joinHostPort appends a default port unless the server already carries one.
func joinHostPort(server, port string) string {
	if _, _, err := net.SplitHostPort(server); err == nil {
		return server
	}
	if ip := net.ParseIP(server); ip != nil && ip.To4() == nil {
		// Bare IPv6 literal: bracket it before appending the port.
		return "[" + server + "]:" + port
	}
	return server + ":" + port
}

func resolverFromOptions(ctx context.Context, options map[string]any) (resolverFunc, error) {
	server := dnsServerSetting(options)
	if server == "" {
		return systemResolver, nil
	}

	transport, endpoint, err := dnsEndpoint(server)
	if err != nil {
		return nil, err
	}

	switch transport {
	case "doh":
		resolver := dohResolver{endpoint: endpoint}
		return resolver.resolve, nil
	default:
		client := &dns.Client{
			Net:     transport,
			Timeout: queryTimeout,
		}
		if transport == "tcp-tls" {
			host, _, splitErr := net.SplitHostPort(endpoint)
			if splitErr != nil {
				host = endpoint
			}
			client.TLSConfig = &tls.Config{ServerName: host}
		}
		return func(ctx context.Context, name string) ([]net.IP, error) {
			return resolveWithClient(ctx, client, endpoint, name)
		}, nil
	}
}

func systemResolver(ctx context.Context, name string) ([]net.IP, error) {
	addrs, err := net.DefaultResolver.LookupIPAddr(ctx, name)
	if err != nil {
		return nil, err
	}
	ips := make([]net.IP, 0, len(addrs))
	for _, addr := range addrs {
		ips = append(ips, addr.IP)
	}
	return ips, nil
}

// resolveWithClient queries both A and AAAA records and merges the answers.
func resolveWithClient(ctx context.Context, client *dns.Client, endpoint, name string) ([]net.IP, error) {
	ipv4, err4 := exchange(ctx, client, endpoint, name, dns.TypeA)
	ipv6, err6 := exchange(ctx, client, endpoint, name, dns.TypeAAAA)
	if err4 != nil && err6 != nil {
		return nil, fmt.Errorf("DNS 查询失败: %v / %v", err4, err6)
	}
	return append(ipv4, ipv6...), nil
}

func exchange(ctx context.Context, client *dns.Client, endpoint, name string, qtype uint16) ([]net.IP, error) {
	query := new(dns.Msg)
	query.SetQuestion(dns.Fqdn(name), qtype)
	query.RecursionDesired = true

	response, _, err := client.ExchangeContext(ctx, query, endpoint)
	if err != nil {
		return nil, err
	}
	return answerIPs(response), nil
}

func answerIPs(msg *dns.Msg) []net.IP {
	var ips []net.IP
	for _, record := range msg.Answer {
		switch answer := record.(type) {
		case *dns.A:
			if answer.A != nil {
				ips = append(ips, answer.A)
			}
		case *dns.AAAA:
			if answer.AAAA != nil {
				ips = append(ips, answer.AAAA)
			}
		}
	}
	return ips
}

// dohResolver speaks RFC 8484 DNS-over-HTTPS (POST wire-format queries).
type dohResolver struct {
	endpoint string
}

func (r dohResolver) exchange(ctx context.Context, name string, qtype uint16) ([]net.IP, error) {
	query := new(dns.Msg)
	query.SetQuestion(dns.Fqdn(name), qtype)
	query.RecursionDesired = true

	wire, err := query.Pack()
	if err != nil {
		return nil, fmt.Errorf("编码 DNS 请求失败: %w", err)
	}

	httpClient := &http.Client{Timeout: queryTimeout}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, r.endpoint, bytes.NewReader(wire))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", dohContentType)
	req.Header.Set("Accept", dohContentType)

	resp, err := httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("DoH 请求失败: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("DoH 请求失败: HTTP %d", resp.StatusCode)
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("读取 DoH 响应失败: %w", err)
	}
	response := new(dns.Msg)
	if err := response.Unpack(body); err != nil {
		return nil, fmt.Errorf("解析 DoH 响应失败: %w", err)
	}
	return answerIPs(response), nil
}

// resolve queries both A and AAAA records and merges the answers.
func (r dohResolver) resolve(ctx context.Context, name string) ([]net.IP, error) {
	ipv4, err4 := r.exchange(ctx, name, dns.TypeA)
	ipv6, err6 := r.exchange(ctx, name, dns.TypeAAAA)
	if err4 != nil && err6 != nil {
		return nil, fmt.Errorf("DNS 查询失败: %v / %v", err4, err6)
	}
	return append(ipv4, ipv6...), nil
}
