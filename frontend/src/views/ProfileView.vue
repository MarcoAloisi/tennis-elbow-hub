<template>
  <div class="profile-page">
    <div v-if="loading" class="loading">Loading profile...</div>
    <div v-else-if="error" class="error-msg">{{ error }}</div>
    <div v-else-if="profile" class="profile-container">

      <!-- Avatar -->
      <div class="avatar-section">
        <img :src="profile.avatar_url || defaultAvatar" class="avatar" alt="Avatar" />
        <div v-if="editMode" class="avatar-upload">
          <label class="upload-label">
            Change Avatar
            <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleAvatarChange" hidden />
          </label>
          <p class="hint">Max 2MB · JPEG, PNG, WebP</p>
        </div>
      </div>

      <!-- Header -->
      <div class="profile-header">
        <h1>{{ profile.display_name || 'No name set' }}</h1>
        <p class="member-since">Member since {{ memberSince }}</p>
        <button class="edit-btn" @click="toggleEdit">
          {{ editMode ? 'Cancel' : 'Edit Profile' }}
        </button>
      </div>

      <!-- View mode -->
      <div v-if="!editMode" class="profile-info">
        <p v-if="profile.bio" class="bio">{{ profile.bio }}</p>

        <div class="fields">
          <div v-if="profile.in_game_name" class="field-row">
            <span class="label">In-Game Name</span>
            <span>
              {{ profile.in_game_name }}
              <span v-if="profile.player_verified" class="badge verified">Verified</span>
              <span v-else-if="profile.player_name" class="badge pending">Pending Approval</span>
            </span>
          </div>
          <div v-if="profile.tours?.length" class="field-row">
            <span class="label">Tours</span>
            <span>{{ profile.tours.map(t => t.toUpperCase()).join(', ') }}</span>
          </div>
          <div v-if="profile.favorite_tennis_player" class="field-row">
            <span class="label">Favourite Player</span>
            <span>{{ profile.favorite_tennis_player }}</span>
          </div>
          <div v-if="profile.favorite_tournament" class="field-row">
            <span class="label">Favourite Tournament</span>
            <span>{{ profile.favorite_tournament }}</span>
          </div>
          <div v-if="profile.birthday" class="field-row">
            <span class="label">Birthday</span>
            <span>{{ profile.birthday }}</span>
          </div>
        </div>

        <!-- Player stats -->
        <div v-if="profile.player_verified && profile.player_stats" class="stats-section">
          <h2>Player Stats</h2>
          <div class="stats-grid">
            <div class="stat">
              <span class="stat-val">{{ profile.player_stats.total_matches }}</span>
              <span class="stat-label">Matches</span>
            </div>
            <div class="stat">
              <span class="stat-val">{{ profile.player_stats.wins }}</span>
              <span class="stat-label">Wins</span>
            </div>
            <div class="stat">
              <span class="stat-val">{{ profile.player_stats.losses }}</span>
              <span class="stat-label">Losses</span>
            </div>
            <div class="stat">
              <span class="stat-val">{{ profile.player_stats.latest_elo ?? '—' }}</span>
              <span class="stat-label">ELO</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Edit mode -->
      <form v-else class="edit-form" @submit.prevent="saveProfile">
        <div class="field">
          <label>Display Name</label>
          <input v-model="form.display_name" type="text" />
        </div>
        <div class="field">
          <label>Bio</label>
          <textarea v-model="form.bio" rows="3" placeholder="Tell the community about yourself..."></textarea>
        </div>
        <div class="field">
          <label>Birthday</label>
          <input v-model="form.birthday" type="date" />
        </div>
        <div class="field">
          <label>Tours</label>
          <div class="checkbox-group">
            <label class="checkbox">
              <input type="checkbox" value="xkt" v-model="form.tours" /> XKT
            </label>
            <label class="checkbox">
              <input type="checkbox" value="wtsl" v-model="form.tours" /> WTSL
            </label>
          </div>
        </div>
        <div class="field">
          <label>In-Game Name</label>
          <input v-model="form.in_game_name" type="text" placeholder="Your in-game display name" />
        </div>
        <div class="field">
          <label>Link to Player Record</label>
          <select v-model="form.player_name">
            <option value="">— not linked —</option>
            <option v-for="p in players" :key="p" :value="p">{{ p }}</option>
          </select>
          <p class="hint">Select your player record from the database. Requires admin approval to show stats.</p>
        </div>
        <div class="field">
          <label>Favourite Tennis Player</label>
          <input v-model="form.favorite_tennis_player" type="text" />
        </div>
        <div class="field">
          <label>Favourite Tournament</label>
          <input v-model="form.favorite_tournament" type="text" />
        </div>

        <p v-if="saveError" class="error-msg">{{ saveError }}</p>
        <button type="submit" :disabled="saving">{{ saving ? 'Saving...' : 'Save Changes' }}</button>
      </form>

    </div>

    <!-- Find a Player -->
    <div class="search-section">
      <h2 class="search-title">Find a Player</h2>
      <div class="search-bar">
        <Search :size="16" class="search-icon" />
        <input
          v-model="searchQuery"
          @input="onSearchInput"
          type="text"
          placeholder="Search by display name…"
          class="search-input"
        />
      </div>
      <p v-if="searchError" class="search-error">{{ searchError }}</p>
      <div v-if="searchLoading" class="search-loading">Searching…</div>
      <div v-else-if="searchResults.length" class="search-results">
        <div
          v-for="r in searchResults"
          :key="r.user_id"
          class="search-result-card"
          @click="router.push(`/profile/${r.user_id}`)"
        >
          <img
            :src="r.avatar_url || `https://ui-avatars.com/api/?background=3BB143&color=fff&name=${encodeURIComponent(r.display_name)}`"
            class="result-avatar"
            alt=""
          />
          <div class="result-info">
            <span class="result-name">{{ r.display_name }}</span>
            <span v-if="r.player_verified && r.player_name" class="result-player">{{ r.player_name }} ✓</span>
          </div>
        </div>
      </div>
      <p v-else-if="searchQuery.length >= 2 && !searchLoading" class="search-empty">No players found.</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Search } from 'lucide-vue-next'
import { useProfile } from '@/composables/useProfile'
import { apiUrl } from '@/config/api'
import { supabase } from '@/config/supabase'

const router = useRouter()
const { profile, loading, error, fetchMyProfile, updateProfile, uploadAvatar, fetchPlayers } = useProfile()

// User search
interface SearchResult {
  user_id: string
  display_name: string
  avatar_url: string | null
  player_name: string | null
  player_verified: boolean
}
const searchQuery = ref('')
const searchResults = ref<SearchResult[]>([])
const searchLoading = ref(false)
const searchError = ref('')
let searchTimeout: ReturnType<typeof setTimeout> | null = null

async function doSearch() {
  const q = searchQuery.value.trim()
  if (q.length < 2) { searchResults.value = []; return }
  searchLoading.value = true
  searchError.value = ''
  try {
    const { data } = await supabase.auth.getSession()
    const res = await fetch(apiUrl(`/api/profile/search?q=${encodeURIComponent(q)}`), {
      headers: { Authorization: `Bearer ${data.session?.access_token}` },
    })
    if (!res.ok) throw new Error()
    searchResults.value = await res.json()
  } catch {
    searchError.value = 'Search failed.'
  } finally {
    searchLoading.value = false
  }
}

function onSearchInput() {
  if (searchTimeout) clearTimeout(searchTimeout)
  searchTimeout = setTimeout(doSearch, 350)
}

const editMode = ref(false)
const saving = ref(false)
const saveError = ref<string | null>(null)
const players = ref<string[]>([])

const defaultAvatar = computed(() => {
  const name = profile.value?.display_name || 'TE4'
  return `https://ui-avatars.com/api/?background=3BB143&color=fff&name=${encodeURIComponent(name)}`
})

const form = ref({
  display_name: '',
  bio: '',
  birthday: '',
  tours: [] as string[],
  in_game_name: '',
  player_name: '',
  favorite_tennis_player: '',
  favorite_tournament: '',
})

const memberSince = computed(() => {
  if (!profile.value) return ''
  return new Date(profile.value.created_at).toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'long',
  })
})

function toggleEdit() {
  if (!editMode.value && profile.value) {
    form.value = {
      display_name: profile.value.display_name || '',
      bio: profile.value.bio || '',
      birthday: profile.value.birthday || '',
      tours: profile.value.tours ? [...profile.value.tours] : [],
      in_game_name: profile.value.in_game_name || '',
      player_name: profile.value.player_name || '',
      favorite_tennis_player: profile.value.favorite_tennis_player || '',
      favorite_tournament: profile.value.favorite_tournament || '',
    }
  }
  editMode.value = !editMode.value
}

async function saveProfile() {
  saving.value = true
  saveError.value = null
  try {
    await updateProfile({
      ...form.value,
      birthday: form.value.birthday || null,
      player_name: form.value.player_name || null,
    })
    editMode.value = false
  } catch (e: any) {
    saveError.value = e.message || 'Failed to save'
  } finally {
    saving.value = false
  }
}

async function handleAvatarChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  await uploadAvatar(file)
}

onMounted(async () => {
  await fetchMyProfile()
  players.value = await fetchPlayers()
})
</script>

<style scoped>
.profile-page {
  max-width: 700px;
  margin: var(--space-8) auto;
  padding: 0 var(--space-4);
}
.loading {
  text-align: center;
  padding: var(--space-16);
  color: var(--color-text-secondary);
}
.error-msg {
  color: var(--color-error);
  text-align: center;
  padding: var(--space-8);
}
.avatar-section {
  text-align: center;
  margin-bottom: var(--space-6);
}
.avatar {
  width: 120px;
  height: 120px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid var(--color-brand-primary);
}
.avatar-upload {
  margin-top: var(--space-3);
}
.upload-label {
  display: inline-block;
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-brand-primary);
  color: var(--color-brand-primary);
  cursor: pointer;
  font-size: var(--font-size-sm);
}
.profile-header {
  text-align: center;
  margin-bottom: var(--space-8);
}
.member-since {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  margin-bottom: var(--space-3);
}
.edit-btn {
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-brand-primary);
  background: transparent;
  color: var(--color-brand-primary);
  cursor: pointer;
  font-size: var(--font-size-sm);
}
.bio {
  color: var(--color-text-secondary);
  line-height: var(--line-height-relaxed);
  margin-bottom: var(--space-6);
}
.fields {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-bottom: var(--space-8);
}
.field-row {
  display: flex;
  gap: var(--space-3);
  align-items: baseline;
}
.label {
  font-weight: var(--font-weight-semibold);
  min-width: 170px;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}
.badge {
  font-size: var(--font-size-xs);
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  margin-left: var(--space-2);
  font-weight: var(--font-weight-semibold);
}
.badge.verified {
  background: var(--color-success);
  color: #000;
}
.badge.pending {
  background: var(--color-warning, var(--color-warning));
  color: #000;
}
.stats-section {
  margin-top: var(--space-8);
  padding-top: var(--space-6);
  border-top: 1px solid var(--color-border);
}
.stats-section h2 {
  margin-bottom: var(--space-4);
  color: var(--color-text-secondary);
}
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--space-3);
}
.stat {
  background: var(--color-bg-secondary);
  border-radius: var(--radius-md);
  padding: var(--space-4);
  text-align: center;
  border: 1px solid var(--color-border);
}
.stat-val {
  display: block;
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-brand-primary);
}
.stat-label {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}
.edit-form .field {
  margin-bottom: var(--space-4);
}
.edit-form label {
  display: block;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  margin-bottom: var(--space-1);
  font-weight: var(--font-weight-medium);
}
.edit-form input,
.edit-form textarea,
.edit-form select {
  width: 100%;
  padding: var(--space-3) var(--space-3);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border);
  background: var(--color-bg-secondary);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  box-sizing: border-box;
}
.checkbox-group {
  display: flex;
  gap: var(--space-4);
}
.checkbox {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  cursor: pointer;
  font-size: var(--font-size-sm);
}
.hint {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  margin-top: var(--space-1);
}
button[type="submit"] {
  padding: var(--space-3) var(--space-8);
  border-radius: var(--radius-md);
  background: var(--color-brand-primary);
  color: var(--color-text-inverse);
  border: none;
  cursor: pointer;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
}
button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

/* Search section */
.search-section {
  max-width: 700px;
  margin: var(--space-8) auto 0;
  padding: var(--space-6);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}
.search-title {
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: var(--letter-spacing-wide);
  margin: 0 0 var(--space-4) 0;
}
.search-bar {
  position: relative;
  display: flex;
  align-items: center;
}
.search-icon {
  position: absolute;
  left: 12px;
  color: var(--color-text-muted);
  pointer-events: none;
}
.search-input {
  width: 100%;
  padding: var(--space-3) var(--space-3) var(--space-3) var(--space-8);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border);
  background: var(--color-bg-secondary);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  box-sizing: border-box;
  transition: border-color var(--transition-fast);
}
.search-input:focus {
  outline: none;
  border-color: var(--color-brand-primary);
}
.search-loading, .search-empty, .search-error {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  text-align: center;
  padding: var(--space-4) 0;
  margin: 0;
}
.search-error { color: var(--color-error); }
.search-results {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: var(--space-3);
}
.search-result-card {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border);
  cursor: pointer;
  transition: all var(--transition-fast);
}
.search-result-card:hover {
  border-color: var(--color-brand-primary);
  background: var(--color-bg-hover);
}
.result-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}
.result-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.result-name {
  font-weight: var(--font-weight-semibold);
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}
.result-player {
  font-size: var(--font-size-xs);
  color: var(--color-brand-primary);
}
</style>
