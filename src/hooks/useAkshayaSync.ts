import { useEffect, useRef, useState } from 'react';
import { getWebSocketUrl } from '../lib/api';

export interface WsEventMessage {
  type: string;
  data: unknown;
}

const INITIAL_RECONNECT_MS = 2000;
const MAX_RECONNECT_MS = 15000;
const PING_INTERVAL_MS = 15000;

export function useAkshayaWebSocket(onEvent: (event: WsEventMessage) => void) {
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let reconnectDelayMs = INITIAL_RECONNECT_MS;
    let disposed = false;

    const clearPingTimer = () => {
      if (pingTimer !== null) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer !== null) return;
      const delay = reconnectDelayMs;
      reconnectDelayMs = Math.min(MAX_RECONNECT_MS, reconnectDelayMs * 2);
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    };

    const connect = () => {
      if (disposed) return;
      clearPingTimer();

      const url = getWebSocketUrl('/ws/events');
      let socket: WebSocket;
      try {
        socket = new WebSocket(url);
      } catch {
        setConnected(false);
        scheduleReconnect();
        return;
      }
      ws = socket;

      socket.onopen = () => {
        if (disposed || ws !== socket) return;
        reconnectDelayMs = INITIAL_RECONNECT_MS;
        setConnected(true);
        pingTimer = window.setInterval(() => {
          if (ws === socket && socket.readyState === WebSocket.OPEN) {
            try {
              socket.send('ping');
            } catch {
              socket.close();
            }
          }
        }, PING_INTERVAL_MS);
      };

      socket.onmessage = (evt) => {
        if (disposed || ws !== socket) return;
        try {
          const parsed = JSON.parse(evt.data) as WsEventMessage;
          if (parsed && parsed.type && parsed.type !== 'pong') {
            onEventRef.current(parsed);
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = () => {
        if (ws !== socket) return;
        ws = null;
        setConnected(false);
        clearPingTimer();
        scheduleReconnect();
      };

      socket.onerror = () => {
        if (ws === socket && socket.readyState !== WebSocket.CLOSED) {
          socket.close();
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      clearPingTimer();
      if (ws) {
        const socket = ws;
        ws = null;
        socket.close();
      }
    };
  }, []);

  return { connected };
}
