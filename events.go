package main

import "github.com/egoist/mygo"

// OpenToolPayload asks the frontend to open a tool's page.
type OpenToolPayload struct {
	ToolID string `json:"toolId"`
}

// OpenTool is emitted when a tool is picked from the tray menu, so the
// window opens straight on that tool's page.
var OpenTool = mygo.NewEvent[OpenToolPayload]("open-tool")
