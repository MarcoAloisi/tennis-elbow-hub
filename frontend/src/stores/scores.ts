/**
 * Pinia store for live scores
 */
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { apiUrl } from '@/config/api'

interface ScoreFilters {
    surface: string | null
    startedOnly: boolean
    minElo: number | null
    maxElo: number | null
    searchQuery: string
}

// Structured, already-parsed sets/games/points/server state for a live match,
// computed once by the backend (score_parser.py) so the frontend never has
// to re-parse the raw score string itself.
interface LiveMatchState {
    sets: [string, string][]
    sets_won: [number, number]
    current_set_games: [number, number]
    current_points: [string, string] | null
    current_points_numeric: [number, number] | null
    server: number | null
    is_tiebreak: boolean
    games_per_set: number
}

interface GameInfo {
    trial: number
    player_config: number
    nb_set: number
    skill_mode: number
    games_per_set: number
    control_mode: number
    preview: number
    tiredness: boolean
    mode_display: string
    sets_display: string
}

export interface MatchRef {
    matchId: string
    player1: string
    player2: string
}

// Shape of a single server entry in the WS/REST scores payload
// (matches backend `GameServer` in app/models/game_server.py).
export interface GameServer {
    port: number
    match_name: string
    game_info: GameInfo
    max_ping: number
    elo: number
    nb_game: number
    tag_line: string
    score: string
    other_elo: number
    give_up_rate: number
    reputation: number
    surface_name: string
    creation_time_ms: number // in seconds, despite the name
    is_started: boolean
    // Live win probability {p1, p2} — singles matches only; null for
    // doubles, bot opponents, or matches with 0 ELO on either side.
    win_probability: { p1: number; p2: number } | null
    // Point scores seen so far in the game in progress, e.g. ['15-0', '30-15 BP'];
    // singles matches only, null for doubles.
    point_trail: string[] | null
    player_names: [string, string]
    match_id: string
    live_state: LiveMatchState | null
    surface_display: string
    // Pace of the exact XKT court, higher is faster; null for base-game courts.
    court_pace: number | null
    tournament_display: string
    mod: string
}

export const useScoresStore = defineStore('scores', () => {
    // State
    const servers = ref<GameServer[]>([])
    const isLoading = ref<boolean>(true)
    const error = ref<string | null>(null)
    const lastUpdated = ref<string | null>(null)
    // `lastUpdated` on this device's clock, in ms, so the page can tell its age.
    const fetchedAt = ref<number | null>(null)
    const filters = ref<ScoreFilters>({
        surface: null,
        startedOnly: false,
        minElo: null,
        maxElo: null,
        searchQuery: ''
    })

    // Daily stats from backend API (finished matches only)
    const dailyStats = ref<any>({
        date: null,
        xkt: { total: 0, bo1: 0, bo3: 0, bo5: 0 },
        wtsl: { total: 0, bo1: 0, bo3: 0, bo5: 0 },
        vanilla: { total: 0, bo1: 0, bo3: 0, bo5: 0 }
    })

    // Monthly average stats from backend API
    const monthlyStats = ref<any>({
        date_range: null,
        days_recorded: 0,
        xkt: { avg_total: 0, avg_bo1: 0, avg_bo3: 0, avg_bo5: 0 },
        wtsl: { avg_total: 0, avg_bo1: 0, avg_bo3: 0, avg_bo5: 0 },
        vanilla: { avg_total: 0, avg_bo1: 0, avg_bo3: 0, avg_bo5: 0 }
    })

    // Top players for the month
    const topPlayers = ref<any[]>([])

    // Getters
    const filteredServers = computed(() => {
        let result = servers.value

        if (filters.value.searchQuery) {
            const query = filters.value.searchQuery.toLowerCase()
            result = result.filter(s =>
                s.match_name.toLowerCase().includes(query) ||
                s.surface_name.toLowerCase().includes(query)
            )
        }

        if (filters.value.surface) {
            result = result.filter(s =>
                s.surface_name.toLowerCase().includes(filters.value.surface!.toLowerCase())
            )
        }

        if (filters.value.startedOnly) {
            result = result.filter(s => s.is_started)
        }

        if (filters.value.minElo !== null) {
            result = result.filter(s => s.elo >= filters.value.minElo!)
        }

        if (filters.value.maxElo !== null) {
            result = result.filter(s => s.elo <= filters.value.maxElo!)
        }

        // Live matches first, waiting last. Copy before sorting so this
        // never mutates `servers.value` itself (result === servers.value
        // when no filter above ran). Array.prototype.sort is stable, so
        // matches within each group keep their existing relative order.
        result = [...result].sort((a, b) => Number(b.is_started) - Number(a.is_started))

        return result
    })

    const serverCount = computed(() => servers.value.length)
    const activeMatchCount = computed(() => servers.value.filter(s => s.is_started).length)

    // Total finished matches today
    const dailyStatsTotal = computed(() => {
        const s = dailyStats.value
        return s.xkt.total + s.wtsl.total + s.vanilla.total
    })

    // A tick newer than the one we hold left the server moments ago, so the gap
    // between its timestamp and our clock is clock error, not age. The smallest
    // gap seen is the closest estimate.
    let clockError = Infinity
    function setTimestamp(timestamp: string) {
        const serverMs = Date.parse(timestamp)
        if (lastUpdated.value && serverMs > Date.parse(lastUpdated.value)) {
            clockError = Math.min(clockError, Date.now() - serverMs)
        }
        lastUpdated.value = timestamp
        fetchedAt.value = serverMs + (Number.isFinite(clockError) ? clockError : 0)
    }

    // Actions
    async function fetchScores() {
        isLoading.value = true
        error.value = null

        try {
            const params = new URLSearchParams()
            if (filters.value.surface) params.append('surface', filters.value.surface)
            if (filters.value.startedOnly) params.append('started_only', 'true')
            if (filters.value.minElo) params.append('min_elo', String(filters.value.minElo))
            if (filters.value.maxElo) params.append('max_elo', String(filters.value.maxElo))

            const qs = params.toString()
            const url = apiUrl(`/api/scores${qs ? '?' + qs : ''}`)
            const response = await fetch(url)

            if (!response.ok) {
                throw new Error(`HTTP error ${response.status}`)
            }

            const data = await response.json()
            servers.value = data.servers || []
            setTimestamp(data.timestamp)
        } catch (e: any) {
            error.value = e.message
            console.error('Failed to fetch scores:', e)
        } finally {
            isLoading.value = false
        }
    }

    async function fetchDailyStats() {
        try {
            const url = apiUrl('/api/scores/stats/today')
            const response = await fetch(url)

            if (!response.ok) {
                throw new Error(`HTTP error ${response.status}`)
            }

            const data = await response.json()
            dailyStats.value = data
        } catch (e) {
            console.error('Failed to fetch daily stats:', e)
        }
    }

    async function fetchMonthlyStats(timeRange: string = 'this_month') {
        try {
            const url = apiUrl(`/api/scores/stats/monthly?time_range=${timeRange}`)
            const response = await fetch(url)

            if (!response.ok) {
                throw new Error(`HTTP error ${response.status}`)
            }

            const data = await response.json()
            monthlyStats.value = data
        } catch (e) {
            console.error('Failed to fetch monthly stats:', e)
        }
    }

    async function fetchTopPlayers(timeRange: string = 'this_month') {
        try {
            const url = apiUrl(`/api/scores/stats/top-players?time_range=${timeRange}`)
            const response = await fetch(url)

            if (!response.ok) {
                throw new Error(`HTTP error ${response.status}`)
            }

            const data = await response.json()
            topPlayers.value = data
        } catch (e) {
            console.error('Failed to fetch top players:', e)
        }
    }

    function updateFromWebSocket(data: any) {
        if (data && data.servers) {
            servers.value = data.servers
            setTimestamp(data.timestamp)
            error.value = null
        }
    }

    function setFilter<K extends keyof ScoreFilters>(key: K, value: ScoreFilters[K]) {
        filters.value[key] = value
    }

    function clearFilters() {
        filters.value = {
            surface: null,
            startedOnly: false,
            minElo: null,
            maxElo: null,
            searchQuery: ''
        }
    }

    function clearError() {
        error.value = null
    }

    // Expose stats as alias to dailyStats for template compatibility
    const stats = computed(() => dailyStats.value)

    return {
        // State
        servers,
        isLoading,
        error,
        lastUpdated,
        fetchedAt,
        filters,
        dailyStats,
        monthlyStats,
        topPlayers,
        // Getters
        filteredServers,
        serverCount,
        activeMatchCount,
        dailyStatsTotal,
        stats,
        // Actions
        fetchScores,
        fetchDailyStats,
        fetchMonthlyStats,
        fetchTopPlayers,
        updateFromWebSocket,
        setFilter,
        clearFilters,
        clearError
    }
})
