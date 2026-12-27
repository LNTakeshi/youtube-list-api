package api

import (
	"encoding/json"
	"net/http"
	"time"
	"youtubelist/application/service"
	"youtubelist/application/status"

	"github.com/morikuni/failure"
)

// GetStatus は部屋の状況を返す。getListと違い、部屋がなくても作らない
func (u *Usecase) GetStatus(rw http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	rw.Header().Set("Access-Control-Allow-Origin", "*")
	rw.Header().Set("Content-Type", "application/json")
	rw.Header().Set("Cache-Control", "no-store")
	if r.Method != http.MethodGet {
		Error{Error: "リクエストがおかしい"}.WriteJSON(rw)
		return
	}
	roomID := r.URL.Query().Get("room_id")
	if roomID == "" {
		Error{Error: "room_idがありません"}.WriteJSON(rw)
		return
	}
	getList, err := service.NewService(roomID, "", u.FsCli, u.Redis).FindRoom(ctx)
	if err != nil {
		rw.WriteHeader(http.StatusInternalServerError)
		u.Log.Errorf(ctx, "%+v", failure.Wrap(err))
		return
	}
	b, err := json.Marshal(status.NewGetStatus(getList, time.Now()))
	if err != nil {
		rw.WriteHeader(http.StatusInternalServerError)
		u.Log.Errorf(ctx, "%+v", failure.Wrap(err))
		return
	}
	rw.Write(b)
}
