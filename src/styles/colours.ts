// styles/colors.ts

const colours = {
  background: "#455962", //main background for app: Charcoal
  panelBackground: "#264653", //background used within panels: Payne's Gray
  border: "#ECE7C9", //used for borders on panels: Xanthous
  text: "#ECE7C9", //default text colour: Xanthous
  textSecondary: "#ECE7C9", //default text colour: Xanthous
  warning: "#A60628", //default text colour: Xanthous
  warningBackground: "#FF6800", //default text colour: Xanthous
  primary: "#0F8180", // --primary: hsl(24,84%,24%)
  secondary: "#A2238B", // --secondary: hsl(194,100%,16%)
  tertiary: "#FFC415", // --secondary: hsl(198,70%,65%)
  quaternary: "#ED1D24", // --secondary: hsl(198,70%,65%)
  icon: "#ECE7C9", //default icon colour, same as text: Xanthous
  idleText: "#00A693", //idle text colour, used in places like navigation bar where you're disttinguising between active inactive selections: Persian Green
  idleIcon: "#00A693", //idle icon colour, same as text: Persian Green
  trackTrue: "#81b0ff",
  trackFalse: "#767577",
  thumbTrue: "#f5dd4b",
  thumbFalse: "#f4f3f4",
  graphAvailable: "#F2C164", // Bright red
  graphOnLoan: "#00A693", // Blue
  graphMissing: "#E24A33", // Purple
  
  graphLostAssumed: "#FF7F0E", // Gold
  humeGreen: "#72BF44", 


  graph1: "#52AD9E", // Ocean Mist 500
  graph2: "#E4D01B", // Golden Glow 500
  graph3: "#B129D6", // Purple 500
  graph4: "#74BEB1", // Ocean Mist 400
  graph5: "#EAD948", // Golden Glow 400
  graph6: "#C054DE", // Purple 400
  graph7: "#97CEC5", // Ocean Mist 300
  graph8: "#EFE376", // Golden Glow 300
  graph9: "#D07EE7", // Purple 300
  graph10: "#418B7E", // Ocean Mist 600
  graph11: "#B7A615", // Golden Glow 600
  graph12: "#8D21AB", // Purple 600
  graph13: "#31685F", // Ocean Mist 700
  graph14: "#897D10", // Golden Glow 700
  graph15: "#6A1881", // Purple 700
  graph16: "#BADED8", // Ocean Mist 200
  graph17: "#F4ECA4", // Golden Glow 200
  graph18: "#E0A9EF", // Purple 200
  graph19: "#21453F", // Ocean Mist 800
  graph20: "#5B530B", // Golden Glow 800
};

const lightColours = {
  background: "#F2F2F2", // --bg: hsl(300,0%,95%)
  panelBackground: "#FFFFFF", // --bg-light: hsl(300,50%,100%)
  border: "#808080", // --border: hsl(0,0%,50%)
  text: "#0A0A0A", // --text: hsl(300,0%,4%)
  textSecondary: "#474747", // --text-muted: hsl(0,0%,28%)
  warning: "#7E5952", // --danger: hsl(9,21%,41%)
  warningBackground: "#6B6543", // --warning: hsl(52,23%,34%)
  primary: "#0F8180", // --primary: hsl(24,84%,24%)
  secondary: "#A2238B", // --secondary: hsl(194,100%,16%)
  tertiary: "#FFC415", // --secondary: hsl(198,70%,65%)
  quaternary: "#ED1D24", // --secondary: hsl(198,70%,65%)
  icon: "#0A0A0A", // same as text
  idleText: "#808080", // --border: idle/inactive states
  idleIcon: "#808080",
  trackTrue: "#0F8180", // primary
  trackFalse: "#9E9E9E", // --border-muted: hsl(340,0%,62%)
  thumbTrue: "#F2F2F2", // bg
  thumbFalse: "#474747", // text-muted
  graphAvailable: "#0A0A0A", // --text
  graphExcluded: "#9E9E9E", // --border-muted
  graphOnLoan: "#003E52", // --secondary
  graphMissing: "#7E5952", // --danger
  graphLostAssumed: "#6B6543", // --warning
  humeGreen: "#72BF44",


  graph1: "#52AD9E", // Ocean Mist 500
  graph2: "#E4D01B", // Golden Glow 500
  graph3: "#B129D6", // Purple 500
  graph4: "#74BEB1", // Ocean Mist 400
  graph5: "#EAD948", // Golden Glow 400
  graph6: "#C054DE", // Purple 400
  graph7: "#97CEC5", // Ocean Mist 300
  graph8: "#EFE376", // Golden Glow 300
  graph9: "#D07EE7", // Purple 300
  graph10: "#418B7E", // Ocean Mist 600
  graph11: "#B7A615", // Golden Glow 600
  graph12: "#8D21AB", // Purple 600
  graph13: "#31685F", // Ocean Mist 700
  graph14: "#897D10", // Golden Glow 700
  graph15: "#6A1881", // Purple 700
  graph16: "#BADED8", // Ocean Mist 200
  graph17: "#F4ECA4", // Golden Glow 200
  graph18: "#E0A9EF", // Purple 200
  graph19: "#21453F", // Ocean Mist 800
  graph20: "#5B530B", // Golden Glow 800
};

const darkColours = {
  background: "#0A0A0A", // --bg: hsl(300,0%,4%)
  panelBackground: "#171717", // --bg-light: hsl(0,0%,9%)
  border: "#474747", // --border: hsl(0,0%,28%)
  text: "#F2F2F2", // --text: hsl(300,0%,95%)
  textSecondary: "#B0B0B0", // --text-muted: hsl(300,0%,69%)
  warning: "#BB938B", // --danger: hsl(9,26%,64%)
  warningBackground: "#A6A17D", // --warning: hsl(52,19%,57%)
  primary: "#0F8180", // --primary: hsl(24,84%,24%)
  secondary: "#A2238B", // --secondary: hsl(194,100%,16%)
  tertiary: "#FFC415", // --secondary: hsl(198,70%,65%)
  quaternary: "#ED1D24", // --secondary: hsl(198,70%,65%)
  icon: "#F2F2F2", // same as text
  idleText: "#B0B0B0", // --text-muted
  idleIcon: "#B0B0B0",
  trackTrue: "#0F8180", // primary
  trackFalse: "#2E2E2E", // --border-muted: hsl(300,0%,18%)
  thumbTrue: "#F2F2F2", // text
  thumbFalse: "#636363", // --highlight: hsl(330,0%,39%)
  graphAvailable: "#0F8180", // --primary
  graphExcluded: "#636363", // --highlight
  graphOnLoan: "#67BFE5", // --secondary
  graphMissing: "#BB938B", // --danger
  graphLostAssumed: "#A6A17D", // --warning
  humeGreen: "#72BF44",


  graph1: "#52AD9E", // Ocean Mist 500
  graph2: "#E4D01B", // Golden Glow 500
  graph3: "#B129D6", // Purple 500
  graph4: "#74BEB1", // Ocean Mist 400
  graph5: "#EAD948", // Golden Glow 400
  graph6: "#C054DE", // Purple 400
  graph7: "#97CEC5", // Ocean Mist 300
  graph8: "#EFE376", // Golden Glow 300
  graph9: "#D07EE7", // Purple 300
  graph10: "#418B7E", // Ocean Mist 600
  graph11: "#B7A615", // Golden Glow 600
  graph12: "#8D21AB", // Purple 600
  graph13: "#31685F", // Ocean Mist 700
  graph14: "#897D10", // Golden Glow 700
  graph15: "#6A1881", // Purple 700
  graph16: "#BADED8", // Ocean Mist 200
  graph17: "#F4ECA4", // Golden Glow 200
  graph18: "#E0A9EF", // Purple 200
  graph19: "#21453F", // Ocean Mist 800
  graph20: "#5B530B", // Golden Glow 800
};

/* REMOVED THEMES — commented out, not deleted

const tealGoldColours = {
  background: "#FFFFFF", // Pure white background
  panelBackground: "#F8F9FA", // Very light grey for panels
  border: "#DEE2E6", // Soft light grey separators
  text: "#212529", // Dark grey/almost black text
  textSecondary: "#6C757D", // Medium grey for secondary text
  warning: "#C0392B", // Pomegranate Red — destructive actions & critical alerts
  warningBackground: "#FF3B2F", // Vibrant Pomegranate Red — alert banners & error states
  primary: "#009B8F", // Persian Teal — primary CTAs, active nav, interactive elements
  secondary: "#F4A100", // Saffron Gold — highlights, discoveries, top performers
  icon: "#212529", // Dark grey for icons, same as text
  idleText: "#ADB5BD", // Light grey for idle text
  idleIcon: "#ADB5BD", // Light grey for idle icons
  trackTrue: "#009B8F", // Persian Teal for active toggle track
  trackFalse: "#DEE2E6",
  thumbTrue: "#FFFFFF",
  thumbFalse: "#6C757D",
  graphAvailable: "#264653",
  graphExcluded: "#9D9C9E",
  graphOnLoan: "#00A693",
  graphMissing: "#E24A33",
  graphLostAssumed: "#FF7F0E",
  humeGreen: "#458620ff",

  graph1: "#E24A33",
  graph2: "#348ABD",
  graph3: "#988ED5",
  graph4: "#FBC15E",
  graph5: "#8EBA42",
  graph6: "#FF7F0E",
  graph7: "#17BECF",
  graph8: "#1F77B4",
  graph9: "#A60628",
  graph10: "#7A68A6",
  graph11: "#00A693",
  graph12: "#F13A13",
  graph13: "#FFB300",
  graph14: "#803E75",
  graph15: "#FF6800",
  graph16: "#00538A",
  graph17: "#C10020",
  graph18: "#007D34",
  graph19: "#F6768E",
  graph20: "#FF34FF",
};

*/ // END REMOVED THEMES (tealGoldColours)

const modernColours = {
  background: "#FFFFFF", // White
  panelBackground: "#F5F5F5", // Near-white panel
  border: "#D1D1D1", // Mid grey border
  text: "#111111", // Near-black text
  textSecondary: "#555555", // Mid grey secondary text
  warning: "#C0392B", // Red — destructive actions
  warningBackground: "#FF3B2F", // Vibrant red — alert banners
  primary: "#0F8180", // --primary: hsl(24,84%,24%)
  secondary: "#A2238B", // --secondary: hsl(194,100%,16%)
  tertiary: "#FFC415", // --secondary: hsl(198,70%,65%)
  quaternary: "#ED1D24", // --secondary: hsl(198,70%,65%)
  icon: "#111111", // Near-black icons
  idleText: "#AAAAAA", // Light grey — idle/inactive states
  idleIcon: "#AAAAAA",
  trackTrue: "#111111", // Black active toggle track
  trackFalse: "#D1D1D1", // Grey inactive toggle track
  thumbTrue: "#FFFFFF",
  thumbFalse: "#888888",
  graphAvailable: "#111111", // Black
  graphExcluded: "#CCCCCC", // Light grey
  graphOnLoan: "#555555", // Mid grey
  graphMissing: "#E24A33", // Keep red for visibility
  graphLostAssumed: "#888888", // Darker grey
  humeGreen: "#444444",

  graph1: "#52AD9E", // Ocean Mist 500
  graph2: "#E4D01B", // Golden Glow 500
  graph3: "#B129D6", // Purple 500
  graph4: "#74BEB1", // Ocean Mist 400
  graph5: "#EAD948", // Golden Glow 400
  graph6: "#C054DE", // Purple 400
  graph7: "#97CEC5", // Ocean Mist 300
  graph8: "#EFE376", // Golden Glow 300
  graph9: "#D07EE7", // Purple 300
  graph10: "#418B7E", // Ocean Mist 600
  graph11: "#B7A615", // Golden Glow 600
  graph12: "#8D21AB", // Purple 600
  graph13: "#31685F", // Ocean Mist 700
  graph14: "#897D10", // Golden Glow 700
  graph15: "#6A1881", // Purple 700
  graph16: "#BADED8", // Ocean Mist 200
  graph17: "#F4ECA4", // Golden Glow 200
  graph18: "#E0A9EF", // Purple 200
  graph19: "#21453F", // Ocean Mist 800
  graph20: "#5B530B", // Golden Glow 800
};

/* REMOVED THEMES (continued) — commented out, not deleted

const midnightGardenColours = {
  background: "#ffffff", // White — clean light background like Modern
  panelBackground: "#f5f3f7", // Barely-tinted lavender white — subtle palette nod
  border: "#ddd5e3", // Very soft lavender-grey — hint of Amethyst Smoke
  text: "#141414", // Onyx — high contrast dark text
  textSecondary: "#6f458c", // Velvet Orchid — coloured accent for secondary text
  warning: "#C0392B", // Pomegranate Red — destructive actions
  warningBackground: "#FF3B2F", // Vibrant red — alert banners
  primary: "#97b488", // Muted Olive — primary CTAs, active nav
  secondary: "#7a8c45", // Palm Leaf — highlights, discoveries
  icon: "#141414", // Onyx — icons follow text colour
  idleText: "#a488b4", // Amethyst Smoke — muted purple flourish for idle states
  idleIcon: "#a488b4", // Amethyst Smoke — muted purple flourish for idle icons
  trackTrue: "#97b488", // Muted Olive for active toggle track
  trackFalse: "#ddd5e3", // Soft border grey for inactive track
  thumbTrue: "#ffffff",
  thumbFalse: "#6f458c",
  graphAvailable: "#97b488", // Muted Olive
  graphExcluded: "#9D9C9E",
  graphOnLoan: "#7a8c45", // Palm Leaf
  graphMissing: "#E24A33",
  graphLostAssumed: "#FF7F0E",
  humeGreen: "#7a8c45", // Palm Leaf

  graph1: "#E24A33",
  graph2: "#348ABD",
  graph3: "#988ED5",
  graph4: "#FBC15E",
  graph5: "#8EBA42",
  graph6: "#FF7F0E",
  graph7: "#17BECF",
  graph8: "#1F77B4",
  graph9: "#A60628",
  graph10: "#7A68A6",
  graph11: "#00A693",
  graph12: "#F13A13",
  graph13: "#FFB300",
  graph14: "#803E75",
  graph15: "#FF6800",
  graph16: "#00538A",
  graph17: "#C10020",
  graph18: "#007D34",
  graph19: "#F6768E",
  graph20: "#FF34FF",
};

const vintageScholarColours = {
  background: "#fffade", // Cornsilk — warm cream main background
  panelBackground: "#ffffff", // White — clean panel surfaces
  border: "#007a7a", // Teal — sharp teal borders
  text: "#000000", // Black — high contrast text
  textSecondary: "#800000", // Maroon — secondary/supporting text
  warning: "#800000", // Maroon — destructive actions
  warningBackground: "#ff0a0a", // Red — alert banners & error states
  primary: "#007a7a", // Teal — primary CTAs, active nav
  secondary: "#f5d000", // Gold — highlights, discoveries
  icon: "#000000", // Black — icons follow text colour
  idleText: "#00a3a3", // Light Sea Green — idle/inactive nav text
  idleIcon: "#00a3a3", // Light Sea Green — idle/inactive icons
  trackTrue: "#007a7a", // Teal for active toggle track
  trackFalse: "#cccccc",
  thumbTrue: "#fffade",
  thumbFalse: "#ffffff",
  graphAvailable: "#007a7a", // Teal
  graphExcluded: "#9D9C9E",
  graphOnLoan: "#00a3a3", // Light Sea Green
  graphMissing: "#ff0a0a", // Red
  graphLostAssumed: "#f5d000", // Gold
  humeGreen: "#007a7a", // Teal

  graph1: "#E24A33",
  graph2: "#348ABD",
  graph3: "#988ED5",
  graph4: "#FBC15E",
  graph5: "#8EBA42",
  graph6: "#FF7F0E",
  graph7: "#17BECF",
  graph8: "#1F77B4",
  graph9: "#A60628",
  graph10: "#7A68A6",
  graph11: "#00A693",
  graph12: "#F13A13",
  graph13: "#FFB300",
  graph14: "#803E75",
  graph15: "#FF6800",
  graph16: "#00538A",
  graph17: "#C10020",
  graph18: "#007D34",
  graph19: "#F6768E",
  graph20: "#FF34FF",
};

const noirColours = {
  background: "#0A0A0A",       // bg — near-black main background
  panelBackground: "#171717",  // bg-light — slightly lifted panel surface
  border: "#474747",           // border
  text: "#F2F2F2",             // text — bright near-white
  textSecondary: "#B0B0B0",    // text-muted — soft grey
  warning: "#BB928B",          // danger — muted terracotta
  warningBackground: "#2A1A18",// dark danger tint — subtle alert backgrounds
  primary: "#E99595",          // primary — muted rose
  secondary: "#58C5CA",        // secondary — muted cyan
  icon: "#F2F2F2",             // same as text
  idleText: "#636363",         // highlight — mid-grey idle states
  idleIcon: "#636363",
  trackTrue: "#E99595",        // primary rose for active track
  trackFalse: "#2E2E2E",       // border-muted for inactive track
  thumbTrue: "#F2F2F2",        // bright thumb on active track
  thumbFalse: "#636363",       // mid-grey thumb on inactive track
  graphAvailable: "#85A894",   // success green
  graphExcluded: "#2E2E2E",    // border-muted, near-invisible
  graphOnLoan: "#58C5CA",      // secondary cyan
  graphMissing: "#E99595",     // primary rose — draws attention
  graphLostAssumed: "#A6A17D", // warning khaki
  humeGreen: "#85A894",        // success green

  graph1: "#E24A33",
  graph2: "#348ABD",
  graph3: "#988ED5",
  graph4: "#FBC15E",
  graph5: "#8EBA42",
  graph6: "#FF7F0E",
  graph7: "#17BECF",
  graph8: "#1F77B4",
  graph9: "#A60628",
  graph10: "#7A68A6",
  graph11: "#00A693",
  graph12: "#F13A13",
  graph13: "#FFB300",
  graph14: "#803E75",
  graph15: "#FF6800",
  graph16: "#00538A",
  graph17: "#C10020",
  graph18: "#007D34",
  graph19: "#F6768E",
  graph20: "#FF34FF",
};

*/ // END REMOVED THEMES

export {
  lightColours,
  darkColours,
  modernColours,
};
export default colours;




