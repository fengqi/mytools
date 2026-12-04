// Package htpasswd generates and verifies Apache/Nginx htpasswd entries.
package htpasswd

import (
	"context"
	"crypto/md5"
	"crypto/rand"
	"crypto/sha1"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"strconv"
	"strings"

	"golang.org/x/crypto/bcrypt"
	"mytools/internal/tools"
)

const (
	keyAlgorithm  = "algorithm"
	keyBcryptCost = "bcryptCost"
	keyUsername   = "username"
	keyEntry      = "entry"
)

const (
	algoBcrypt = "bcrypt"
	algoAPR1   = "apr1"
	algoSHA1   = "sha1"

	minBcryptCost     = 4
	maxBcryptCost     = 17
	defaultBcryptCost = 10

	// itoa64 is the 64-character alphabet used by Apache APR1-MD5 crypt.
	itoa64 = "./0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

	// randomPasswordPool avoids ':', whitespace, and quotes that complicate htpasswd/shell usage.
	randomPasswordPool = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*_-+="
	randomPasswordLen  = 16
)

type tool struct{}

// New returns the htpasswd generator tool.
func New() tools.Tool {
	return tool{}
}

func init() {
	tools.Register(New())
}

func (tool) Meta() tools.Meta {
	return tools.Meta{
		ID:          "htpasswd",
		Title:       "htpasswd 密码生成",
		Description: "生成与校验 Apache / Nginx Basic Auth 密码条目，支持 bcrypt、APR1-MD5 与 SHA-1",
		Category:    "encode",
		Icon:        "HT",
		Color:       "violet",
		Implemented: true,
	}
}

func (tool) DefaultSettings() map[string]any {
	return map[string]any{
		keyAlgorithm:  algoBcrypt,
		keyBcryptCost: defaultBcryptCost,
	}
}

type generateOutput struct {
	Username  string `json:"username"`
	Algorithm string `json:"algorithm"`
	Hash      string `json:"hash"`
	Entry     string `json:"entry"`
}

type verifyOutput struct {
	Valid     bool   `json:"valid"`
	Username  string `json:"username,omitempty"`
	Algorithm string `json:"algorithm"`
	Detail    string `json:"detail"`
}

func (tool) Run(_ context.Context, req tools.Request) (tools.Response, error) {
	switch req.Action {
	case "generate":
		return runGenerate(req.Text, req.Options)
	case "verify":
		return runVerify(req.Text, req.Options)
	case "random":
		pw, err := randomPassword(randomPasswordLen)
		if err != nil {
			return tools.Response{}, err
		}
		return tools.Response{Text: pw}, nil
	default:
		return tools.Response{}, fmt.Errorf("不支持的操作 %q", req.Action)
	}
}

func runGenerate(password string, options map[string]any) (tools.Response, error) {
	username := strings.TrimSpace(stringSetting(options, keyUsername, ""))
	if username == "" {
		return tools.Response{}, fmt.Errorf("请输入用户名")
	}
	if strings.ContainsAny(username, ":\r\n") {
		return tools.Response{}, fmt.Errorf("用户名不能包含冒号或换行符")
	}
	if password == "" {
		return tools.Response{}, fmt.Errorf("请输入密码")
	}
	if strings.ContainsAny(password, "\r\n") {
		return tools.Response{}, fmt.Errorf("密码不能包含换行符")
	}

	algo := stringSetting(options, keyAlgorithm, algoBcrypt)
	var hash string
	var err error
	switch algo {
	case algoBcrypt:
		cost := intSetting(options, keyBcryptCost, defaultBcryptCost, minBcryptCost, maxBcryptCost)
		hash, err = hashBcrypt(password, cost)
	case algoAPR1:
		var salt string
		salt, err = randomSalt(8)
		if err == nil {
			hash = hashAPR1(password, salt)
		}
	case algoSHA1:
		hash = hashSHA1(password)
	default:
		return tools.Response{}, fmt.Errorf("不支持的加密算法 %q", algo)
	}
	if err != nil {
		return tools.Response{}, err
	}

	out := generateOutput{
		Username:  username,
		Algorithm: algo,
		Hash:      hash,
		Entry:     username + ":" + hash,
	}
	data, err := json.Marshal(out)
	if err != nil {
		return tools.Response{}, err
	}
	return tools.Response{Text: string(data)}, nil
}

func runVerify(password string, options map[string]any) (tools.Response, error) {
	if password == "" {
		return tools.Response{}, fmt.Errorf("请输入待校验的明文密码")
	}
	entry := strings.TrimSpace(stringSetting(options, keyEntry, ""))
	if entry == "" {
		return tools.Response{}, fmt.Errorf("请输入 htpasswd 条目或哈希字符串")
	}

	var username string
	hash := entry
	if before, after, ok := strings.Cut(entry, ":"); ok {
		username = strings.TrimSpace(before)
		hash = strings.TrimSpace(after)
		if hash == "" {
			return tools.Response{}, fmt.Errorf("条目缺少哈希部分")
		}
	}

	valid, algo, detail, err := verifyHash(password, hash)
	if err != nil {
		return tools.Response{}, err
	}

	out := verifyOutput{
		Valid:     valid,
		Username:  username,
		Algorithm: algo,
		Detail:    detail,
	}
	data, err := json.Marshal(out)
	if err != nil {
		return tools.Response{}, err
	}
	return tools.Response{Text: string(data)}, nil
}

func hashBcrypt(password string, cost int) (string, error) {
	hashed, err := bcrypt.GenerateFromPassword([]byte(password), cost)
	if err != nil {
		if errors.Is(err, bcrypt.ErrPasswordTooLong) {
			return "", fmt.Errorf("bcrypt 密码长度不能超过 72 字节")
		}
		return "", fmt.Errorf("bcrypt 加密失败: %w", err)
	}
	return string(hashed), nil
}

func hashSHA1(password string) string {
	sum := sha1.Sum([]byte(password))
	return "{SHA}" + base64.StdEncoding.EncodeToString(sum[:])
}

// hashAPR1 implements Apache's $apr1$ MD5-based password hash (apr_md5_encode).
func hashAPR1(password, salt string) string {
	const prefix = "$apr1$"
	if len(salt) > 8 {
		salt = salt[:8]
	}

	ctx := md5.New()
	ctx.Write([]byte(password))
	ctx.Write([]byte(prefix))
	ctx.Write([]byte(salt))

	final := md5.New()
	final.Write([]byte(password))
	final.Write([]byte(salt))
	final.Write([]byte(password))
	finalSum := final.Sum(nil)

	for pl := len(password); pl > 0; pl -= 16 {
		n := min(pl, 16)
		ctx.Write(finalSum[:n])
	}

	for i := len(password); i > 0; i >>= 1 {
		if i&1 != 0 {
			ctx.Write([]byte{0})
		} else {
			ctx.Write([]byte{password[0]})
		}
	}
	finalSum = ctx.Sum(nil)

	for i := range 1000 {
		round := md5.New()
		if i&1 != 0 {
			round.Write([]byte(password))
		} else {
			round.Write(finalSum)
		}
		if i%3 != 0 {
			round.Write([]byte(salt))
		}
		if i%7 != 0 {
			round.Write([]byte(password))
		}
		if i&1 != 0 {
			round.Write(finalSum)
		} else {
			round.Write([]byte(password))
		}
		finalSum = round.Sum(nil)
	}

	var encoded strings.Builder
	encoded.Grow(len(prefix) + len(salt) + 1 + 22)
	encoded.WriteString(prefix)
	encoded.WriteString(salt)
	encoded.WriteByte('$')
	writeTo64(&encoded, uint32(finalSum[0])<<16|uint32(finalSum[6])<<8|uint32(finalSum[12]), 4)
	writeTo64(&encoded, uint32(finalSum[1])<<16|uint32(finalSum[7])<<8|uint32(finalSum[13]), 4)
	writeTo64(&encoded, uint32(finalSum[2])<<16|uint32(finalSum[8])<<8|uint32(finalSum[14]), 4)
	writeTo64(&encoded, uint32(finalSum[3])<<16|uint32(finalSum[9])<<8|uint32(finalSum[15]), 4)
	writeTo64(&encoded, uint32(finalSum[4])<<16|uint32(finalSum[10])<<8|uint32(finalSum[5]), 4)
	writeTo64(&encoded, uint32(finalSum[11]), 2)
	return encoded.String()
}

func writeTo64(out *strings.Builder, v uint32, count int) {
	for range count {
		out.WriteByte(itoa64[v&0x3f])
		v >>= 6
	}
}

func verifyHash(password, hash string) (valid bool, algo, detail string, err error) {
	switch {
	case strings.HasPrefix(hash, "$2a$") || strings.HasPrefix(hash, "$2b$") || strings.HasPrefix(hash, "$2y$"):
		cost := parseBcryptCost(hash)
		detail = "bcrypt"
		if cost > 0 {
			detail = fmt.Sprintf("cost = %d", cost)
		}
		cmpErr := bcrypt.CompareHashAndPassword([]byte(hash), []byte(password))
		if cmpErr == nil {
			return true, algoBcrypt, detail, nil
		}
		if errors.Is(cmpErr, bcrypt.ErrMismatchedHashAndPassword) {
			return false, algoBcrypt, detail, nil
		}
		return false, "", "", fmt.Errorf("无效的 bcrypt 哈希: %w", cmpErr)

	case strings.HasPrefix(hash, "$apr1$"):
		rest := strings.TrimPrefix(hash, "$apr1$")
		salt, digest, ok := strings.Cut(rest, "$")
		if !ok || salt == "" || len(salt) > 8 || len(digest) != 22 {
			return false, "", "", fmt.Errorf("无效的 APR1-MD5 哈希格式")
		}
		expected := hashAPR1(password, salt)
		matched := subtle.ConstantTimeCompare([]byte(expected), []byte(hash)) == 1
		return matched, algoAPR1, "Apache MD5", nil

	case strings.HasPrefix(hash, "{SHA}"):
		expected := hashSHA1(password)
		matched := subtle.ConstantTimeCompare([]byte(expected), []byte(hash)) == 1
		return matched, algoSHA1, "SHA-1 (无盐)", nil

	default:
		return false, "", "", fmt.Errorf("不支持或无法识别的哈希格式（支持 bcrypt / $apr1$ / {SHA}）")
	}
}

func parseBcryptCost(hash string) int {
	if len(hash) < 7 || hash[3] != '$' || hash[6] != '$' {
		return 0
	}
	cost, err := strconv.Atoi(hash[4:6])
	if err != nil {
		return 0
	}
	return cost
}

func randomSalt(length int) (string, error) {
	return randomFromPool(itoa64, length)
}

func randomPassword(length int) (string, error) {
	return randomFromPool(randomPasswordPool, length)
}

func randomFromPool(pool string, length int) (string, error) {
	out := make([]byte, length)
	limit := big.NewInt(int64(len(pool)))
	for i := range length {
		n, err := rand.Int(rand.Reader, limit)
		if err != nil {
			return "", fmt.Errorf("随机数生成失败: %w", err)
		}
		out[i] = pool[n.Int64()]
	}
	return string(out), nil
}

func stringSetting(options map[string]any, key, fallback string) string {
	if value, ok := options[key].(string); ok && value != "" {
		return value
	}
	return fallback
}

func intSetting(options map[string]any, key string, fallback, min, max int) int {
	value := fallback
	switch v := options[key].(type) {
	case float64:
		value = int(v)
	case int:
		value = v
	}
	if value < min {
		value = min
	}
	if value > max {
		value = max
	}
	return value
}
