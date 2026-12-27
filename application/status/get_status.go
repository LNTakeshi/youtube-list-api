package status

import (
	"time"
	"youtubelist/domain/entity"
)

// GetStatus は部屋の状況の要約。誰でも読めるので、URLや送信者は含めない
type GetStatus struct {
	Exists       bool   `json:"exists"`
	CurrentIndex int    `json:"currentIndex"`
	Playing      bool   `json:"playing"`
	CurrentTitle string `json:"currentTitle"`
	WaitingCount int    `json:"waitingCount"`
	WaitSeconds  int    `json:"waitSeconds"`
}

func NewGetStatus(e *entity.GetList, now time.Time) GetStatus {
	if e == nil {
		return GetStatus{CurrentIndex: -1}
	}
	count, seconds := e.Waiting(now)
	res := GetStatus{
		Exists:       true,
		CurrentIndex: e.Info.CurrentIndex,
		Playing:      e.CurrentRemainingSeconds(now) > 0,
		WaitingCount: count,
		WaitSeconds:  seconds,
	}
	if res.Playing {
		res.CurrentTitle = e.Data[e.Info.CurrentIndex].Title
	}
	return res
}
