package iplookup

import "strings"

const (
	keyLanguage  = "language"
	keyDNSServer = "dnsServer"
)

// DefaultSettings is the initial state of the settings dialog.
func DefaultSettings() map[string]any {
	return map[string]any{
		keyLanguage:  "cn",
		keyDNSServer: "",
	}
}

func stringSetting(options map[string]any, key, fallback string) string {
	if value, ok := options[key].(string); ok && value != "" {
		return value
	}
	return fallback
}

// languageSetting returns the ipdb language key (e.g. "CN"), defaulting to cn.
func languageSetting(options map[string]any) string {
	value := strings.ToLower(stringSetting(options, keyLanguage, "cn"))
	if value == "" {
		value = "cn"
	}
	return strings.ToUpper(value)
}

// dnsServerSetting returns the trimmed custom DNS server; empty means system.
func dnsServerSetting(options map[string]any) string {
	return strings.TrimSpace(stringSetting(options, keyDNSServer, ""))
}
