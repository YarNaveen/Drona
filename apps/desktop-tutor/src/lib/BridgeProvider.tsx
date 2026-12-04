import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AnyEnvelope, MessageMap, MessageType } from '@mentor/shared-protocol';
import { TutorBridge, type SocketStatus } from '../bridge';

interface BridgeValue {
  socket: SocketStatus;
  vscode: boolean;
  send<T extends MessageType>(type: T, payload: MessageMap[T]): boolean;
  subscribe(listener: (msg: AnyEnvelope) => void): () => void;
}

const BridgeContext = createContext<BridgeValue | null>(null);

export function BridgeProvider({ children }: { children: ReactNode }) {
  // Created eagerly: child components subscribe in their own effects, which run before ours.
  const [bridge] = useState(() => new TutorBridge());
  const [socket, setSocket] = useState<SocketStatus>('connecting');
  const [vscode, setVscode] = useState(false);

  useEffect(() => {
    const offStatus = bridge.onStatus((s) => {
      setSocket(s);
      if (s !== 'open') setVscode(false);
    });
    const offMessage = bridge.onMessage((msg) => {
      if (msg.type === 'peers') setVscode(msg.payload.vscode);
    });
    bridge.connect();
    return () => {
      offStatus();
      offMessage();
      bridge.close();
    };
  }, [bridge]);

  const value = useMemo<BridgeValue>(
    () => ({
      socket,
      vscode,
      send: (type, payload) => bridge.send(type, payload),
      subscribe: (listener) => bridge.onMessage(listener),
    }),
    [bridge, socket, vscode],
  );

  return <BridgeContext.Provider value={value}>{children}</BridgeContext.Provider>;
}

export function useBridge(): BridgeValue {
  const value = useContext(BridgeContext);
  if (!value) throw new Error('useBridge must be used inside <BridgeProvider>');
  return value;
}
