import {createPinia} from "pinia";
import {createApp} from "vue";
import {createRouter, createWebHashHistory} from "vue-router";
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
app.use(router);
app.use(createPinia());
app.mount("#app");
