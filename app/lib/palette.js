// LCARS colours by name, and the project palettes built from them. A project stores an index into the active
// palette (settings.projectPalette), never a hex, so switching palette recolours everything.
export const LC = {
  std: { orange: '#FF9C00', sunflower: '#F7BD5A', peach: '#FFCC99', yellow: '#FFFF33', butter: '#FFFF9C', rose: '#CD6363', lilac: '#CC99CC', apricot: '#FF9E63', indigo: '#646DCC', periwinkle: '#9C9CFF', blue: '#3399FF', sky: '#99CCFF', cream: '#FFFFCC', tan: '#B1957A', copper: '#ED884C', gold: '#F5ED00', ice: '#DDFFFF' },
  fc: { mauve: '#C19880', clay: '#B46757', berry: '#AE697D', plum: '#97567B', ochre: '#C67825', bronze: '#B28452', olive: '#C2B74B', lavender: '#BEBCDF' },
  nem: { royal: '#0A46EE', cobalt: '#3786FF', azure: '#4B8OFF'.replace('O','0'), aqua: '#87EEFF', slate: '#46616E', rust: '#D45F10', brown: '#A35A1A', moss: '#A89B35', sand: '#DFAF71', sage: '#ACA98A' },
  c29: { cyan: '#31C924'.replace('31C924','31C9F4'), mint: '#72E2E4', teal: '#20788C', jade: '#24BEB2', khaki: '#BC956E', blush: '#D19FA2', grape: '#805070', sapphire: '#2062EE' },
  nx: { frost: '#BDEFFF', ocean: '#009CCE', lime: '#DEFFB5', coral: '#CD6363', mist: '#E7FFFF', steel: '#4D6184' },
  c23: { pureBlue: '#0000FF', sky: '#99CCFF', iris: '#6666FF', green: '#99FF66', forest: '#009900', amber: '#FFCC33', azure: '#66CCFF' },
  alert: { red: '#F5173C', crimson: '#A30E24', ruby: '#BF2042', oxblood: '#330512', bone: '#D9D5B8', parchment: '#F1DFBF', charcoal: '#4C4D47', ash: '#9E9993' },
};
export const PALS = (L => ({
  soft: [L.std.apricot, L.std.butter, '#A6D49F', L.c29.mint, L.std.indigo, L.std.lilac, L.fc.bronze, L.alert.ash],
  spectrum: [L.std.orange, L.c23.amber, L.std.yellow, L.c23.green, L.c23.forest, L.c29.jade, L.nem.aqua, L.std.blue, L.std.indigo, L.std.lilac, L.std.tan, L.alert.ash],
  classic: [L.std.orange, L.std.butter, L.std.indigo, L.std.sky, L.std.lilac, L.std.tan, L.alert.ash],
  nemesis: [L.nem.rust, L.nem.moss, L.c29.jade, L.nem.cobalt, L.nem.aqua, L.fc.mauve, L.nem.sage],
  original: ['#9999FF', '#FF9966', '#FFCC99', '#CC99CC', '#CC6666', '#99CCFF', '#AAAAAA'],
}))(LC);
