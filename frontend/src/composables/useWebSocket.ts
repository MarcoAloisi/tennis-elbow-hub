/**
 * WebSocket composable for real-time data.
 * Stays connected for as long as the component is mounted.
 */
import { ref, onMounted, onUnmounted } from 'vue'

const MAX_RETRY_MS = 30_000
const CONNECT_TIMEOUT_MS = 15_000
const MAX_SILENCE_MS = 300_000

/** Doubles from 1 s up to the cap. The jitter spreads clients out after a server restart. */
export function retryDelay(attempt: number): number {
    return Math.min(MAX_RETRY_MS, 1000 * 2 ** attempt) * (0.5 + Math.random() / 2)
}

/**
 * @param url - URL, or a function returning one so each connect picks up a changed token
 * @param options.silenceMs - Replace an open socket that has delivered nothing for this long
 */
export function useWebSocket(url, { silenceMs = 45_000 }: { silenceMs?: number } = {}) {
    const data = ref(null)
    const isConnected = ref(false)

    let socket: WebSocket | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let attempt = 0
    let lastActivity = 0
    let silenceLimit = silenceMs

    /**
     * Open a connection, replacing the current one if there is any
     */
    function connect() {
        disconnect()

        const rawUrl = typeof url === 'function' ? url() : url
        const wsUrl = rawUrl.startsWith('ws')
            ? rawUrl
            : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}${rawUrl}`

        const ws = new WebSocket(wsUrl)
        let messages = 0
        socket = ws
        lastActivity = Date.now()
        timer = setTimeout(() => ws.close(), CONNECT_TIMEOUT_MS)

        ws.onopen = () => {
            isConnected.value = true
            watchSilence()
        }

        ws.onmessage = (event) => {
            attempt = 0
            // The first message is the snapshot every new connection gets. Only a
            // later one proves the server is pushing again.
            if (++messages > 1) silenceLimit = silenceMs
            watchSilence()
            try {
                data.value = JSON.parse(event.data)
            } catch (e) {
                console.error('Failed to parse WebSocket message:', e)
            }
        }

        ws.onclose = () => {
            disconnect()
            timer = setTimeout(connect, retryDelay(attempt++))
        }
    }

    /**
     * Replace the socket once it has been silent for too long. A server whose own
     * source is down is silent too, so the wait doubles until pushes resume.
     */
    function watchSilence() {
        lastActivity = Date.now()
        clearTimeout(timer)
        timer = setTimeout(() => {
            silenceLimit = Math.min(silenceLimit * 2, MAX_SILENCE_MS)
            connect()
        }, silenceLimit)
    }

    /**
     * Close the connection and stop retrying
     */
    function disconnect() {
        clearTimeout(timer)
        if (socket) {
            socket.onopen = socket.onmessage = socket.onclose = null
            socket.close()
            socket = null
        }
        isConnected.value = false
    }

    function onOnline() {
        attempt = 0
        connect()
    }

    // Timers are throttled or frozen in a hidden tab, so compare clocks on return.
    function onVisibilityChange() {
        if (document.hidden) return
        if (!socket || Date.now() - lastActivity > silenceMs) connect()
    }

    onMounted(() => {
        connect()
        window.addEventListener('online', onOnline)
        document.addEventListener('visibilitychange', onVisibilityChange)
    })

    onUnmounted(() => {
        disconnect()
        window.removeEventListener('online', onOnline)
        document.removeEventListener('visibilitychange', onVisibilityChange)
    })

    return { data, isConnected, connect }
}
