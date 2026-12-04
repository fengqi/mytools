package htpasswd

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"mytools/internal/tools"
)

func TestMeta(t *testing.T) {
	meta := New().Meta()
	if meta.ID != "htpasswd" || meta.Category != "encode" || !meta.Implemented {
		t.Fatalf("unexpected meta: %+v", meta)
	}
}

func TestGenerateAndVerifyBcrypt(t *testing.T) {
	resp, err := New().Run(context.Background(), tools.Request{
		Action: "generate",
		Text:   "s3cr3t!Pass",
		Options: map[string]any{
			keyUsername:   "admin",
			keyAlgorithm:  algoBcrypt,
			keyBcryptCost: 5,
		},
	})
	if err != nil {
		t.Fatalf("generate bcrypt error = %v", err)
	}

	var out generateOutput
	if err := json.Unmarshal([]byte(resp.Text), &out); err != nil {
		t.Fatalf("unmarshal generate output error = %v", err)
	}
	if out.Username != "admin" || out.Algorithm != algoBcrypt {
		t.Fatalf("unexpected metadata: %+v", out)
	}
	if !strings.HasPrefix(out.Hash, "$2a$05$") {
		t.Fatalf("expected $2a$05$ hash, got %q", out.Hash)
	}
	if out.Entry != "admin:"+out.Hash {
		t.Fatalf("unexpected entry %q", out.Entry)
	}

	verifyResp, err := New().Run(context.Background(), tools.Request{
		Action:  "verify",
		Text:    "s3cr3t!Pass",
		Options: map[string]any{keyEntry: out.Entry},
	})
	if err != nil {
		t.Fatalf("verify bcrypt error = %v", err)
	}
	var verified verifyOutput
	if err := json.Unmarshal([]byte(verifyResp.Text), &verified); err != nil {
		t.Fatalf("unmarshal verify output error = %v", err)
	}
	if !verified.Valid || verified.Username != "admin" || verified.Algorithm != algoBcrypt {
		t.Fatalf("expected valid bcrypt verification, got %+v", verified)
	}

	wrongResp, err := New().Run(context.Background(), tools.Request{
		Action:  "verify",
		Text:    "wrong-pass",
		Options: map[string]any{keyEntry: out.Hash},
	})
	if err != nil {
		t.Fatalf("verify wrong password error = %v", err)
	}
	if err := json.Unmarshal([]byte(wrongResp.Text), &verified); err != nil {
		t.Fatalf("unmarshal verify output error = %v", err)
	}
	if verified.Valid {
		t.Fatal("expected invalid result for wrong password")
	}
}

func TestGenerateAndVerifyAPR1(t *testing.T) {
	resp, err := New().Run(context.Background(), tools.Request{
		Action: "generate",
		Text:   "hello-apr1",
		Options: map[string]any{
			keyUsername:  "deploy",
			keyAlgorithm: algoAPR1,
		},
	})
	if err != nil {
		t.Fatalf("generate apr1 error = %v", err)
	}
	var out generateOutput
	if err := json.Unmarshal([]byte(resp.Text), &out); err != nil {
		t.Fatalf("unmarshal error = %v", err)
	}
	if !strings.HasPrefix(out.Hash, "$apr1$") {
		t.Fatalf("expected $apr1$ hash, got %q", out.Hash)
	}

	verifyResp, err := New().Run(context.Background(), tools.Request{
		Action:  "verify",
		Text:    "hello-apr1",
		Options: map[string]any{keyEntry: out.Entry},
	})
	if err != nil {
		t.Fatalf("verify apr1 error = %v", err)
	}
	var verified verifyOutput
	if err := json.Unmarshal([]byte(verifyResp.Text), &verified); err != nil {
		t.Fatalf("unmarshal error = %v", err)
	}
	if !verified.Valid || verified.Algorithm != algoAPR1 {
		t.Fatalf("expected valid apr1 verification, got %+v", verified)
	}
}

func TestGenerateAndVerifySHA1(t *testing.T) {
	resp, err := New().Run(context.Background(), tools.Request{
		Action: "generate",
		Text:   "secret123",
		Options: map[string]any{
			keyUsername:  "alice",
			keyAlgorithm: algoSHA1,
		},
	})
	if err != nil {
		t.Fatalf("generate sha1 error = %v", err)
	}
	var out generateOutput
	if err := json.Unmarshal([]byte(resp.Text), &out); err != nil {
		t.Fatalf("unmarshal error = %v", err)
	}
	if out.Entry != "alice:{SHA}8rFPaOuZX6yzocNSh7d41b14VRE=" {
		t.Fatalf("sha1 entry mismatch: got %q", out.Entry)
	}
}

func TestVerifyApacheHtpasswdVectors(t *testing.T) {
	// Generated with macOS /usr/bin/htpasswd for alice / secret123.
	cases := []struct {
		name  string
		entry string
		algo  string
	}{
		{"bcrypt-2y", "alice:$2y$05$KrX4G5HsNpPjTZHJNem1HOB5ozH82NNHHqhSDfi.JZIxrWxxDowku", algoBcrypt},
		{"apr1", "alice:$apr1$fyYBWBAT$if8e.70mpX5D8fgleJUn9/", algoAPR1},
		{"sha1", "alice:{SHA}8rFPaOuZX6yzocNSh7d41b14VRE=", algoSHA1},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			resp, err := New().Run(context.Background(), tools.Request{
				Action:  "verify",
				Text:    "secret123",
				Options: map[string]any{keyEntry: tc.entry},
			})
			if err != nil {
				t.Fatalf("verify error = %v", err)
			}
			var verified verifyOutput
			if err := json.Unmarshal([]byte(resp.Text), &verified); err != nil {
				t.Fatalf("unmarshal error = %v", err)
			}
			if !verified.Valid || verified.Algorithm != tc.algo || verified.Username != "alice" {
				t.Fatalf("unexpected verify output: %+v", verified)
			}
		})
	}
}

func TestAPR1KnownVector(t *testing.T) {
	got := hashAPR1("secret123", "fyYBWBAT")
	want := "$apr1$fyYBWBAT$if8e.70mpX5D8fgleJUn9/"
	if got != want {
		t.Fatalf("hashAPR1 = %q, want %q", got, want)
	}
}

func TestRandomPassword(t *testing.T) {
	resp, err := New().Run(context.Background(), tools.Request{Action: "random"})
	if err != nil {
		t.Fatalf("random error = %v", err)
	}
	if len(resp.Text) != randomPasswordLen {
		t.Fatalf("expected length %d, got %d", randomPasswordLen, len(resp.Text))
	}
	if strings.ContainsRune(resp.Text, ':') {
		t.Fatalf("random password must not contain colon: %q", resp.Text)
	}
}

func TestValidationErrors(t *testing.T) {
	cases := []struct {
		name string
		req  tools.Request
	}{
		{
			name: "empty username",
			req:  tools.Request{Action: "generate", Text: "pass", Options: map[string]any{keyUsername: "  "}},
		},
		{
			name: "colon in username",
			req:  tools.Request{Action: "generate", Text: "pass", Options: map[string]any{keyUsername: "a:b"}},
		},
		{
			name: "empty password",
			req:  tools.Request{Action: "generate", Text: "", Options: map[string]any{keyUsername: "alice"}},
		},
		{
			name: "bcrypt too long",
			req: tools.Request{
				Action:  "generate",
				Text:    strings.Repeat("x", 73),
				Options: map[string]any{keyUsername: "alice", keyAlgorithm: algoBcrypt},
			},
		},
		{
			name: "unsupported algorithm",
			req: tools.Request{
				Action:  "generate",
				Text:    "pass",
				Options: map[string]any{keyUsername: "alice", keyAlgorithm: "md4"},
			},
		},
		{
			name: "unsupported hash verify",
			req: tools.Request{
				Action:  "verify",
				Text:    "pass",
				Options: map[string]any{keyEntry: "alice:plaintext"},
			},
		},
		{
			name: "unknown action",
			req:  tools.Request{Action: "encode"},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := New().Run(context.Background(), tc.req); err == nil {
				t.Fatal("expected error, got nil")
			}
		})
	}
}
