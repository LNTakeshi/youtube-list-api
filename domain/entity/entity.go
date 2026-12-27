package entity

import "time"

type GetList struct {
	Data        []Data
	PrivateInfo PrivateInfo
	Info        Info
}

func (e *GetList) IsRemovable(index int, UUID string) bool {
	if len(e.Data) < index {
		return false
	}
	if e.Data[index].Deleted {
		return false
	}
	if e.IsMaster(UUID) {
		return true
	}
	return e.PrivateInfo.SenderUUIDArray[index] == UUID
}

type Data struct {
	Time     time.Time
	Url      string
	Title    string
	Username string
	Length   int
	Start    int
	End      int
	Deleted  bool
	IsEndCut bool
}

type PrivateInfo struct {
	MasterID        string
	CreateRoomDate  time.Time
	SenderUUIDArray []string
	LastUpdateDate  time.Time
	TTL             time.Time
}

type Info struct {
	CurrentIndex     int
	CurrentStartedAt time.Time // CurrentIndexの動画の再生が始まった時刻。記録のない古い部屋ではゼロ値
}

// CurrentRemainingSeconds は再生中の動画の残り秒数。再生中でない・分からない場合は0
func (e *GetList) CurrentRemainingSeconds(now time.Time) int {
	i := e.Info.CurrentIndex
	if i < 0 || i >= len(e.Data) || e.Data[i].Deleted || e.Info.CurrentStartedAt.IsZero() {
		return 0
	}
	remaining := e.Data[i].Length - int(now.Sub(e.Info.CurrentStartedAt).Seconds())
	if remaining < 0 {
		return 0
	}
	return remaining
}

// Waiting は、まだ再生されていない動画の本数と、今送った動画が再生されるまでのおおよその秒数
func (e *GetList) Waiting(now time.Time) (count int, seconds int) {
	seconds = e.CurrentRemainingSeconds(now)
	for i := e.Info.CurrentIndex + 1; i < len(e.Data); i++ {
		if e.Data[i].Deleted {
			continue
		}
		count++
		seconds += e.Data[i].Length
	}
	return count, seconds
}

func NewGetList(masterID string) *GetList {
	return &GetList{
		PrivateInfo: PrivateInfo{
			MasterID:       masterID,
			CreateRoomDate: time.Now(),
			LastUpdateDate: time.Now(),
			TTL:            time.Now().Add(time.Hour * 24 * 3),
		},
		Info: Info{CurrentIndex: -1},
	}
}

func (e *GetList) IsMaster(UUID string) bool {
	return e.PrivateInfo.MasterID == UUID
}

func NewData(time time.Time, url string, title string, username string, start int, end int, isEndCut bool) Data {
	return Data{
		Time:     time,
		Url:      url,
		Title:    title,
		Username: username,
		Length:   end - start,
		Start:    start,
		End:      end,
		Deleted:  false,
		IsEndCut: isEndCut,
	}
}
