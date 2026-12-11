// Options the design exposed as tweaks; logic.js reads them as this.props.<name>.
export const settings = {
  projectPalette: "soft", // Project colors; one of soft | spectrum | classic | nemesis | original
  alertBarThick: true, // boolean
  pxPerMin: 1.6, // 1 to 3 px/min
  snap: "5", // one of 5 | 10 | 15
  followDefault: "following move", // one of following move | alone
  offDayRoutines: "dim", // one of dim | hide
  collapseDone: true, // Collapse finished blocks; boolean
  bookedStyle: "alert", // Unscheduled indicator; one of segmented | gauge | alert
  snoozeMin: 30, // Pulse snooze on expand; 1 to 120 min
  taskText: "white", // Task text; one of peach | white
  readouts: true, // Big number readouts; boolean
  spanRoutine: false, // boolean
};
