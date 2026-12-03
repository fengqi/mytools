package main

// Importing each tool package runs its registration in init.
import (
	_ "mytools/internal/tools/base64"
	_ "mytools/internal/tools/caseconvert"
	_ "mytools/internal/tools/holidaycalendar"
	_ "mytools/internal/tools/httpstatus"
	_ "mytools/internal/tools/imageresize"
	_ "mytools/internal/tools/iplookup"
	_ "mytools/internal/tools/jsonformat"
	_ "mytools/internal/tools/qrcode"
	_ "mytools/internal/tools/randomtool"
	_ "mytools/internal/tools/regex"
	_ "mytools/internal/tools/splittext"
	_ "mytools/internal/tools/textdedupe"
	_ "mytools/internal/tools/textsort"
	_ "mytools/internal/tools/timestamp"
	_ "mytools/internal/tools/unicode"
	_ "mytools/internal/tools/urlencode"
	_ "mytools/internal/tools/urlparams"
	_ "mytools/internal/tools/videoaudio"
	_ "mytools/internal/tools/wordcount"
)
