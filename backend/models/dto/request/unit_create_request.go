package request

type UnitCreateRequest struct {
	Code     string  `json:"code"`
	Name     string  `json:"name"`
	Level    string  `json:"level"` // induk | pelaksana | layanan
	ParentID *string `json:"parentId"`
	Location string  `json:"location"`
}
