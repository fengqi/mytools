package tools

import "context"

type placeholder struct {
	meta Meta
}

// Placeholder returns a registered-but-unimplemented tool. Its Run keeps the
// catalog entry clickable while the real logic is still being written.
func Placeholder(meta Meta) Tool {
	meta.Implemented = false
	return placeholder{meta: meta}
}

func (p placeholder) Meta() Meta {
	return p.meta
}

func (placeholder) Run(context.Context, Request) (Response, error) {
	return Response{Text: "该工具待实现"}, nil
}
