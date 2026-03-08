package web

import (
	"github.com/gorilla/mux"
	"net/http"
	"text/template"
	"youtubelist/application/service"
	"youtubelist/errors"

	"github.com/morikuni/failure"
)

func (u *Usecase) GetMasterKey(rw http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	vars := mux.Vars(r)
	id := vars["Num"]

	apiService := service.NewService(id, "", u.FsCli, u.Redis)
	masterKey, err := apiService.GetMasterKey(ctx)
	if err != nil {
		rw.WriteHeader(http.StatusInternalServerError)
		rw.Write([]byte("うまく取れなかった"))
		u.Log.Errorf(ctx, "%+v", failure.Wrap(err))
		return
	}

	tmpl, err := template.ParseFS(f, "html/get_master_key.html")
	if err != nil {
		rw.WriteHeader(http.StatusBadRequest)
		rw.Write([]byte(""))
		u.Log.Errorf(ctx, "%+v", failure.New(errors.ErrBadRequest))
		return
	}

	err = tmpl.Execute(rw, &struct {
		MasterKey string
	}{MasterKey: masterKey})
	if err != nil {
		rw.WriteHeader(http.StatusBadRequest)
		rw.Write([]byte(""))
		u.Log.Errorf(ctx, "%+v", failure.New(errors.ErrBadRequest))
		return
	}
}
