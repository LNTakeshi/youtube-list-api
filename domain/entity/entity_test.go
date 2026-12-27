package entity

import (
	"testing"
	"time"
)

func TestWaiting(t *testing.T) {
	now := time.Date(2026, 12, 27, 21, 0, 0, 0, time.UTC)
	data := []Data{{Length: 100}, {Length: 200}, {Length: 300, Deleted: true}, {Length: 400}}
	tests := []struct {
		name               string
		index              int
		startedAt          time.Time
		remaining, n, secs int
	}{
		{"再生前", -1, time.Time{}, 0, 3, 700},
		{"再生中は残りを含み、削除済みは除く", 1, now.Add(-50 * time.Second), 150, 1, 550},
		{"開始時刻の記録がない古い部屋", 1, time.Time{}, 0, 1, 400},
		{"曲の長さを過ぎている", 0, now.Add(-time.Hour), 0, 2, 600},
		{"再生中の曲が削除された", 2, now.Add(-time.Second), 0, 1, 400},
		{"最後の曲", 3, now.Add(-100 * time.Second), 300, 0, 300},
		{"一覧の範囲外", 9, now, 0, 0, 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			e := &GetList{Data: data, Info: Info{CurrentIndex: tt.index, CurrentStartedAt: tt.startedAt}}
			n, secs := e.Waiting(now)
			if r := e.CurrentRemainingSeconds(now); r != tt.remaining || n != tt.n || secs != tt.secs {
				t.Errorf("残り%d秒 %d本 %d秒", r, n, secs)
			}
		})
	}
}
