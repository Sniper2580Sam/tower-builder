// A shared world inside one browser, for trying things out with no server: every tab opened with ?shared=here joins it.
// It lasts until the last of them closes.
import tuning from '../../data/tuning.json';
import { createHost } from './host';

const host = createHost(tuning, null);
addEventListener('connect', (event) => {
  const port = (event as MessageEvent).ports[0]!;
  const visitor = host.visit((text) => port.postMessage(text), () => port.close());
  port.onmessage = ({ data }: MessageEvent<string | null>) => { if (data === null) visitor.gone(); else visitor.heard(data); };
  port.addEventListener('close', () => visitor.gone());
});
