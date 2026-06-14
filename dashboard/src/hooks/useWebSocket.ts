import { useEffect, useRef, useCallback, useState } from 'react';
import { io, Socket } from 'socket.io-client';

interface SessionStatusEvent {
  sessionId: string;
  status: string;
  timestamp: string;
}

interface QRCodeEvent {
  sessionId: string;
  qrCode: string;
  timestamp: string;
}

interface MessageEvent {
  sessionId: string;
  message: Record<string, unknown>;
  timestamp: string;
}

interface WebSocketEvents {
  onSessionStatus?: (event: SessionStatusEvent) => void;
  onQRCode?: (event: QRCodeEvent) => void;
  onMessage?: (event: MessageEvent) => void;
}

// Use current origin for WebSocket (goes through nginx proxy in Docker)
// Falls back to env var or localhost for development
const SOCKET_URL = import.meta.env.VITE_WS_URL || window.location.origin;

export function useWebSocket(events: WebSocketEvents = {}) {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const connect = useCallback(() => {
    if (socketRef.current?.connected) return;

    // Auth: prefer the user JWT, fall back to an API key (same as api.ts)
    const token = sessionStorage.getItem('openwa_token');
    const apiKey = sessionStorage.getItem('openwa_api_key');

    if (!token && !apiKey) {
      console.warn('[WebSocket] No credential found, skipping connection');
      return;
    }

    const auth: Record<string, string> = token ? { token } : { apiKey: apiKey as string };
    const extraHeaders: Record<string, string> = token
      ? { Authorization: `Bearer ${token}` }
      : { 'X-API-Key': apiKey as string };

    socketRef.current = io(`${SOCKET_URL}/events`, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      auth,
      extraHeaders,
      query: auth,
    });

    socketRef.current.on('connect', () => {
      console.log('[WebSocket] Connected');
      setIsConnected(true);
    });

    socketRef.current.on('disconnect', () => {
      console.log('[WebSocket] Disconnected');
      setIsConnected(false);
    });

    socketRef.current.on('connect_error', error => {
      console.warn('[WebSocket] Connection error:', error.message);
    });
  }, []);

  useEffect(() => {
    connect();

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [connect]);

  // Register event handlers
  useEffect(() => {
    if (!socketRef.current) return;

    const socket = socketRef.current;

    if (events.onSessionStatus) {
      socket.on('session:status', events.onSessionStatus);
    }

    if (events.onQRCode) {
      socket.on('session:qr', events.onQRCode);
    }

    if (events.onMessage) {
      socket.on('session:message', events.onMessage);
    }

    return () => {
      socket.off('session:status');
      socket.off('session:qr');
      socket.off('session:message');
    };
  }, [events.onSessionStatus, events.onQRCode, events.onMessage]);

  return { isConnected };
}
