// Package videoaudio registers the video audio catalog entry.
package videoaudio

import "mytools/internal/tools"

func init() {
	tools.Register(tools.Placeholder(tools.Meta{
		ID:          "video-audio",
		Title:       "视频添加音频",
		Description: "给视频合并音频，支持淡入淡出、时间与音量设置",
		Category:    "daily",
		Icon:        "♪",
		Color:       "violet",
	}))
}
