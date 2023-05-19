// import devtools from "@vue/devtools";
// if (process.env.NODE_ENV === "development") {
//   devtools.connect(/* host, port */);
// }

import {createPinia} from "pinia";
import {createApp} from "vue";
import {createRouter, createWebHashHistory} from "vue-router";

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
  history: createWebHashHistory(),
  routes: routes
});

const app = createApp(App);
app.config.performance = process.env.NODE_ENV === "development";
app.use(router);
app.use(createPinia());
app.use(VueDiff);
app.mount("#app");
