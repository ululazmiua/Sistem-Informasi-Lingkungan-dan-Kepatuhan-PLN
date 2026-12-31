package helper

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"strings"
)

func PanicIfError(err error) {
	if err != nil {
		panic(err)
	}
}

func GenerateID(prefix string) string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	return fmt.Sprintf("%s-%s", strings.ToUpper(prefix), strings.ToUpper(hex.EncodeToString(b)))
}

func FormatBytes(size int64) string {
	if size >= 1048576 {
		return fmt.Sprintf("%.1f MB", float64(size)/1048576.0)
	}
	kb := size / 1024
	if kb < 1 {
		kb = 1
	}
	return fmt.Sprintf("%d KB", kb)
}
