// Named exports let the bundler discard every unselected finish, including the WebPs.
import type { ThemePreset } from "./theme";
import * as artwork from "./hardware";
export { classic } from "./theme";

export const instrument: ThemePreset = {
  name: "instrument",
  radius: 5,
  finish: artwork.instrument,
  colors: {
    background: "#242321",
    panel: "#393834",
    well: "#1D1C19",
    line: "#666158",
    track: "#645F55",
    text: "#FFF9EA",
    muted: "#D7D1C6",
    faint: "#BFB8A8",
    accent: "#FFC360",
    onAccent: "#281903",
    screen: "#151510",
    readout: "#FFB43C",
    grid: "#48412E",
    danger: "#FF7362",
    warning: "#FFBE47",
  },
};

export const stealth: ThemePreset = {
  name: "stealth",
  radius: 5,
  finish: artwork.stealth,
  colors: {
    background: "#111318",
    panel: "#24282E",
    well: "#12161C",
    line: "#474F5A",
    track: "#454E5B",
    text: "#F6F9FD",
    muted: "#C1CDDA",
    faint: "#A5B4C7",
    accent: "#ACE2FF",
    onAccent: "#132938",
    screen: "#090E13",
    readout: "#A5DEFF",
    grid: "#22374A",
    danger: "#FF7569",
    warning: "#FFCC7F",
  },
};

export const steel: ThemePreset = {
  name: "steel",
  radius: 5,
  finish: artwork.steel,
  colors: {
    background: "#C6C9CC",
    panel: "#E2E3E5",
    well: "#F5F5F4",
    line: "#969BA1",
    track: "#A7ADB4",
    text: "#202327",
    muted: "#3D4249",
    faint: "#4E535A",
    accent: "#B82F1C",
    onAccent: "#FFFFFF",
    screen: "#191C1F",
    readout: "#FF805F",
    grid: "#424546",
    danger: "#B02A1A",
    warning: "#965010",
  },
};

export const ember: ThemePreset = {
  name: "ember",
  radius: 5,
  finish: artwork.ember,
  colors: {
    background: "#231915",
    panel: "#402B22",
    well: "#261913",
    line: "#74503D",
    track: "#79513D",
    text: "#FFEDCE",
    muted: "#E9CBA1",
    faint: "#D8AC89",
    accent: "#FF9259",
    onAccent: "#281003",
    screen: "#1B0D06",
    readout: "#FF893D",
    grid: "#4C2E1F",
    danger: "#FF756A",
    warning: "#FFD16C",
  },
};

export const standard: ThemePreset = {
  name: "standard",
  radius: 10,
  colors: {
    background: "#E9EFF8",
    panel: "#F7F9FD",
    well: "#FFFFFF",
    line: "#C8D4E8",
    track: "#C8D6EB",
    text: "#142748",
    muted: "#435878",
    faint: "#506485",
    accent: "#2956DA",
    onAccent: "#FFFFFF",
    screen: "#FFFFFF",
    readout: "#2251D5",
    grid: "#DFE6F3",
    danger: "#BE2E31",
    warning: "#925000",
  },
};

export const ether: ThemePreset = {
  name: "ether",
  radius: 14,
  colors: {
    background: "#1C1636",
    panel: "#3B2859",
    well: "#251B42",
    line: "#74548C",
    track: "#72598F",
    text: "#FFF7FF",
    muted: "#F4E6FF",
    faint: "#CFB5EC",
    accent: "#E4C9FF",
    onAccent: "#30194D",
    screen: "#191331",
    readout: "#D5B5FF",
    grid: "#423557",
    danger: "#FF8E9B",
    warning: "#FFD886",
  },
};

export const neon: ThemePreset = {
  name: "neon",
  radius: 6,
  colors: {
    background: "#051411",
    panel: "#0A211D",
    well: "#10322B",
    line: "#28534B",
    track: "#235449",
    text: "#E7FFF8",
    muted: "#9DD5C5",
    faint: "#89BBAC",
    accent: "#32F4B0",
    onAccent: "#002A24",
    screen: "#061814",
    readout: "#32F4B0",
    grid: "#14372F",
    danger: "#FF796E",
    warning: "#CCFF70",
  },
};

export const blueprint: ThemePreset = {
  name: "blueprint",
  radius: 2,
  colors: {
    background: "#0D3276",
    panel: "#184795",
    well: "#0F367D",
    line: "#568BD0",
    track: "#4776BC",
    text: "#F4F9FF",
    muted: "#C8E6FF",
    faint: "#B4D7FF",
    accent: "#FAFBFF",
    onAccent: "#10347D",
    screen: "#0B3277",
    readout: "#A9E8FF",
    grid: "#275799",
    danger: "#FFAB99",
    warning: "#FFDA86",
  },
};
