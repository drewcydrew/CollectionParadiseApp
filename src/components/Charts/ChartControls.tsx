import { Platform } from "react-native";

import NativeChartControls from "./ChartControls.native";
import WebChartControls from "./ChartControls.web";

export type {
  ChartType,
  DataType,
  ChartControlsProps,
} from "./ChartControlsShared";

const ChartControls =
  Platform.OS === "web" ? WebChartControls : NativeChartControls;

export default ChartControls;
