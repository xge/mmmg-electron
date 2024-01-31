import {createPinia} from "pinia";
import {createApp} from "vue";
import {createRouter, createMemoryHistory, createWebHashHistory} from "vue-router";

import MEGAMOL_THEME from "@renderer/MegaMol.echarts.json";
import {registerTheme, registerTransform, use} from "echarts/core";
import {BarChart, LineChart} from "echarts/charts";
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
  SingleAxisComponent,
  TransformComponent
} from "echarts/components";
import {CanvasRenderer} from "echarts/renderers";
import * as ecSimpleTransform from "@manufac/echarts-simple-transform";

import VueDiff from "vue-diff";
import "vue-diff/dist/index.css";

import App from "./App.vue";
import "./style.scss";

import Picker from "./components/dataset/PickerComponent.vue";
import Visualization from "./components/vis/VisualizationComponent.vue";

const routes = [
  {path: "/", component: Picker},
  {path: "/vis", component: Visualization}
];
const router = createRouter({
  history: process.env.NODE_ENV === "development" ? createWebHashHistory() : createMemoryHistory(),
  routes: routes
});

const app = createApp(App);
app.config.performance = process.env.NODE_ENV === "development";
app.use(router);
app.use(createPinia());
app.use(VueDiff);
app.mount("#app");

// ECharts Setup
registerTheme("megamol", MEGAMOL_THEME);
// @ts-expect-error Someone fucked up the typings on this one.
registerTransform(ecSimpleTransform.aggregate);
use([
  CanvasRenderer,
  BarChart,
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  GridComponent,
  DataZoomComponent,
  MarkLineComponent,
  CanvasRenderer,
  LineChart,
  TitleComponent,
  LegendComponent,
  TooltipComponent,
  SingleAxisComponent,
  TransformComponent
]);
