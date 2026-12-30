import { createRenderer, type CardMessage } from "@/lib/card-renderer";

const render = createRenderer();
self.onmessage = (event: MessageEvent<CardMessage>) => render(event.data);
