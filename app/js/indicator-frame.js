(() => {
  function bootstrap() {
    // The iframe has an opaque origin. Restrict subsequent script/module loads
    // inside it and the workers that inherit this policy from their Blob creator.
    const policy = document.createElement("meta");
    policy.httpEquiv = "Content-Security-Policy";
    policy.content = "script-src 'none'; connect-src 'none'; worker-src blob:";
    document.head.append(policy);

    const prelude = `
      "use strict";
      const reply = self.postMessage.bind(self);
      const json = JSON.stringify.bind(JSON);
      const on = self.addEventListener.bind(self);
      for (const key of ["fetch","XMLHttpRequest","WebSocket","WebSocketStream","EventSource",
          "WebTransport","RTCPeerConnection","importScripts","Worker","SharedWorker",
          "BroadcastChannel","indexedDB","caches","postMessage","FileSystemObserver"]) {
        for (let owner = self; owner; owner = Object.getPrototypeOf(owner)) {
          if (Object.prototype.hasOwnProperty.call(owner,key)) {
            Object.defineProperty(owner,key,{value:undefined,writable:false,configurable:false});
          }
        }
      }
      on("message", ({data: {input, params}}) => {
        const send = reply;
        try {
          const calculate = (
    `;
    const epilogue = `
          );
          if (typeof calculate !== "function") throw new Error("코드는 함수 표현식이어야 합니다.");
          const output = calculate(input, params);
          if (typeof output?.then === "function") throw new Error("동기 함수의 반환값이 필요합니다.");
          const result = json(output ?? {});
          if (!result || result.length > 800000) throw new Error("출력 형식 또는 크기를 확인하세요.");
          send({result});
        } catch (error) {
          send({error:String(error?.message ?? error).slice(0,300)});
        }
      }, {once:true});
    `;

    window.addEventListener("message", event => {
      if (event.source !== parent || event.data?.type !== "wat-indicator" || event.ports.length !== 1) return;
      const port = event.ports[0];
      const {code, input, params} = event.data;
      const url = URL.createObjectURL(new Blob([prelude, code, epilogue], {type:"text/javascript"}));
      let worker;
      let timer;
      const finish = result => {
        clearTimeout(timer);
        worker?.terminate();
        URL.revokeObjectURL(url);
        if (result) port.postMessage(result);
        port.close();
      };
      port.onmessage = () => finish();
      try {
        worker = new Worker(url);
        timer = setTimeout(() => finish({error:"실행 시간 1,500ms 초과"}), 1500);
        worker.addEventListener("message", ({data}) => finish(data), {once:true});
        worker.addEventListener("error", error => {
          error.preventDefault();
          finish({error: (error.message || "지표 문법 또는 초기화 오류").slice(0,300)});
        }, {once:true});
        worker.postMessage({input, params});
      } catch (error) {
        finish({error:error.message});
      }
    });
    parent.postMessage({type:"wat-indicator-ready"},"*");
  }

  if (document.documentElement.hasAttribute("data-wat-indicator-frame")) bootstrap();
  else window.WATModules.indicatorFrameSource = "(" + bootstrap.toString() + ")();";
})();
