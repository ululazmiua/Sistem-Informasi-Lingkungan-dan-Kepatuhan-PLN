package response

type UnitProgressResponse struct {
	UnitID        string `json:"unitId"`
	UnitCode      string `json:"unitCode"`
	UnitName      string `json:"unitName"`
	Location      string `json:"location"`
	MemberCount   int    `json:"memberCount"`
	AssignedCount int    `json:"assignedCount"`
	TotalSubs     int    `json:"totalSubs"`
	Approved      int    `json:"approved"`
	Pending       int    `json:"pending"`
	Revision      int    `json:"revision"`
	Pct           int    `json:"pct"`
}

type ChartPointResponse struct {
	Label    string `json:"label"`
	Full     string `json:"full"`
	Approved int    `json:"approved"`
	Pending  int    `json:"pending"`
	Revision int    `json:"revision"`
	Total    int    `json:"total"`
	Pct      int    `json:"pct"`
}

type DashboardSummaryResponse struct {
	TotalUnits    int                    `json:"totalUnits"`
	TotalTasks    int                    `json:"totalTasks"`
	ApprovedCount int                    `json:"approvedCount"`
	PendingCount  int                    `json:"pendingCount"`
	RevisionCount int                    `json:"revisionCount"`
	UnitProgress  []UnitProgressResponse `json:"unitProgress"`
}
