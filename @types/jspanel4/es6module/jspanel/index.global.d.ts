import {IJSPanelInstance} from "jspanel4";

declare global {
  export type IJSPanelGlobalClosedEvent<TDetails = string> = CustomEvent<TDetails>;

  export interface IJSPanelGlobalEvent<TDetails = string> extends CustomEvent<TDetails> {
    panel: IJSPanelInstance;
  }
  interface DocumentEventMap {
    jspanelbeforeclose: IJSPanelGlobalEvent;
    jspanelbeforemaximize: IJSPanelGlobalEvent;
    jspanelbeforeminimize: IJSPanelGlobalEvent;
    jspanelbeforenormalize: IJSPanelGlobalEvent;
    jspanelbeforesmallify: IJSPanelGlobalEvent;
    jspanelbeforeunsmallify: IJSPanelGlobalEvent;
    jspanelclosed: IJSPanelGlobalClosedEvent;
    jspanelcloseduser: IJSPanelGlobalClosedEvent;
    jspaneldrag: IJSPanelGlobalEvent;
    jspaneldragstart: IJSPanelGlobalEvent;
    jspaneldragstop: IJSPanelGlobalEvent;
    jspanelfronted: IJSPanelGlobalEvent;
    jspanelloaded: IJSPanelGlobalEvent;
    jspanelmaximized: IJSPanelGlobalEvent;
    jspanelminimized: IJSPanelGlobalEvent;
    jspanelnormalized: IJSPanelGlobalEvent;
    jspanelresize: IJSPanelGlobalEvent;
    jspanelresizestart: IJSPanelGlobalEvent;
    jspanelresizestop: IJSPanelGlobalEvent;
    jspanelsmallified: IJSPanelGlobalEvent;
    jspanelsmallifiedmax: IJSPanelGlobalEvent;
    jspanelstatuschange: IJSPanelGlobalEvent;
  }
}
