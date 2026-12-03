package iplookup

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/egoist/mygo"
	"github.com/ipipdotnet/ipdb-go"

	"mytools/internal/tools"
)

const (
	dbFileName = "city.ipdb"
	dbURL      = "https://apt.ourbluecity.com/ipdb/city.ipdb"
	dbSHAURL   = dbURL + ".sha256sum.txt"

	metaFileName = "city.ipdb.meta"

	maxSHASize = 4 << 10   // the sha256sum file is tiny
	maxDBSize  = 256 << 20 // guard against runaway downloads
)

// dbMeta records the fingerprint of the local database and the local time of
// the last successful update. Written only when a real replacement happens.
type dbMeta struct {
	SHA256    string `json:"sha256"`
	UpdatedAt string `json:"updatedAt"`
}

var (
	dbMu   sync.Mutex
	dbInst *ipdb.City
)

func dbFilePath() (string, error) {
	dir, err := mygo.App.Path(mygo.PathUserData)
	if err != nil {
		return "", fmt.Errorf("获取用户数据目录失败: %w", err)
	}
	return filepath.Join(dir, dbFileName), nil
}

func readDBMeta() dbMeta {
	meta := dbMeta{}
	dir, err := mygo.App.Path(mygo.PathUserData)
	if err != nil {
		return meta
	}
	data, err := os.ReadFile(filepath.Join(dir, metaFileName))
	if err != nil {
		return meta
	}
	_ = json.Unmarshal(data, &meta)
	return meta
}

func writeDBMeta(meta dbMeta) error {
	dir, err := mygo.App.Path(mygo.PathUserData)
	if err != nil {
		return err
	}
	data, err := json.Marshal(meta)
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(dir, metaFileName), data, 0o600)
}

// databaseInfo reports the local database fingerprint (sha256) and the last
// successful update time, for display in the settings dialog.
func databaseInfo() (tools.Response, error) {
	path, err := dbFilePath()
	if err != nil {
		return tools.Response{}, err
	}

	info := dbMeta{}
	if _, err := os.Stat(path); os.IsNotExist(err) {
		out, err := json.Marshal(info)
		if err != nil {
			return tools.Response{}, err
		}
		return tools.Response{Text: string(out)}, nil
	}

	meta := readDBMeta()
	if meta.SHA256 == "" {
		data, err := os.ReadFile(path)
		if err != nil {
			return tools.Response{}, fmt.Errorf("读取 IP 库失败: %w", err)
		}
		meta.SHA256 = sha256Hex(data)
	}
	out, err := json.Marshal(meta)
	if err != nil {
		return tools.Response{}, err
	}
	return tools.Response{Text: string(out)}, nil
}

// loadCity returns the shared ipdb instance, loading the database file on
// first use. Callers must not retain the pointer across updates.
func loadCity() (*ipdb.City, error) {
	dbMu.Lock()
	defer dbMu.Unlock()
	if dbInst != nil {
		return dbInst, nil
	}

	path, err := dbFilePath()
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		return nil, fmt.Errorf("IP 库文件不存在")
	}
	if err != nil {
		return nil, fmt.Errorf("读取 IP 库失败: %w", err)
	}
	city, err := ipdb.NewCityFromBytes(data)
	if err != nil {
		return nil, fmt.Errorf("解析 IP 库失败: %w", err)
	}
	dbInst = city
	return dbInst, nil
}

// updateDatabase compares the remote sha256sum with the local file; only a
// mismatch triggers a download. The downloaded file is verified before it
// replaces the local database.
func updateDatabase(ctx context.Context) (tools.Response, error) {
	dbMu.Lock()
	defer dbMu.Unlock()

	remoteSHA, err := fetchRemoteSHA(ctx)
	if err != nil {
		return tools.Response{}, err
	}

	path, err := dbFilePath()
	if err != nil {
		return tools.Response{}, err
	}

	localData, err := os.ReadFile(path)
	switch {
	case err == nil:
		if sha256Hex(localData) == remoteSHA {
			return tools.Response{Text: "IP 库已是最新" + buildTimeSuffix(localData)}, nil
		}
	case os.IsNotExist(err):
		// first update: fall through to download
	default:
		return tools.Response{}, fmt.Errorf("读取本地 IP 库失败: %w", err)
	}

	data, err := fetchDatabase(ctx)
	if err != nil {
		return tools.Response{}, err
	}
	actual := sha256Hex(data)
	if actual != remoteSHA {
		return tools.Response{}, fmt.Errorf(
			"下载的 IP 库校验不一致（期望 %s…，实际 %s…），已放弃替换", remoteSHA[:12], actual[:12])
	}

	if err := os.WriteFile(path, data, 0o600); err != nil {
		return tools.Response{}, fmt.Errorf("写入 IP 库失败: %w", err)
	}
	meta := dbMeta{SHA256: actual, UpdatedAt: time.Now().Format("2006-01-02 15:04:05")}
	if err := writeDBMeta(meta); err != nil {
		return tools.Response{}, fmt.Errorf("记录更新时间失败: %w", err)
	}
	city, err := ipdb.NewCityFromBytes(data)
	if err != nil {
		return tools.Response{}, fmt.Errorf("新 IP 库解析失败: %w", err)
	}
	dbInst = city
	return tools.Response{Text: "IP 库已更新" + buildTimeSuffix(data)}, nil
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func buildTimeSuffix(data []byte) string {
	city, err := ipdb.NewCityFromBytes(data)
	if err != nil {
		return ""
	}
	return "（构建时间 " + city.BuildTime().Format("2006-01-02") + "）"
}

// fetchRemoteSHA downloads the sha256sum file and returns the bare hash.
// It accepts both "<hash>  city.ipdb" and a bare "<hash>".
func fetchRemoteSHA(ctx context.Context) (string, error) {
	body, err := fetch(ctx, dbSHAURL, maxSHASize)
	if err != nil {
		return "", fmt.Errorf("获取校验文件失败: %w", err)
	}
	fields := strings.Fields(strings.TrimSpace(string(body)))
	if len(fields) == 0 {
		return "", fmt.Errorf("校验文件内容为空")
	}
	hash := strings.ToLower(fields[0])
	if len(hash) != 64 || !isHex(hash) {
		return "", fmt.Errorf("校验文件内容无效: %q", fields[0])
	}
	return hash, nil
}

func isHex(text string) bool {
	for _, char := range text {
		if !strings.ContainsRune("0123456789abcdef", char) {
			return false
		}
	}
	return true
}

func fetchDatabase(ctx context.Context) ([]byte, error) {
	data, err := fetch(ctx, dbURL, maxDBSize)
	if err != nil {
		return nil, fmt.Errorf("下载 IP 库失败: %w", err)
	}
	return data, nil
}

func fetch(ctx context.Context, url string, limit int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	client := &http.Client{Timeout: 5 * time.Minute}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, limit))
	if err != nil {
		return nil, err
	}
	return data, nil
}
