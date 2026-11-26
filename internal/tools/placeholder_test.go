package tools

import (
	"context"
	"testing"
)

func TestPlaceholder(t *testing.T) {
	tool := Placeholder(Meta{ID: "example", Title: "示例", Implemented: true})
	if tool.Meta().Implemented {
		t.Fatal("placeholder must not be marked implemented")
	}
	result, err := tool.Run(context.Background(), Request{})
	if err != nil {
		t.Fatal(err)
	}
	if result.Text != "该工具待实现" {
		t.Fatalf("got %q", result.Text)
	}
}
