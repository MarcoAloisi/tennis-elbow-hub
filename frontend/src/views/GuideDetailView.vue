<script setup lang="ts">
import { ArrowLeft, Play, X } from 'lucide-vue-next'
import { onMounted, onServerPrefetch, computed, ref } from 'vue'
import { useHead } from '@unhead/vue'
import { useRoute, useRouter } from 'vue-router'
import { useGuidesStore } from '@/stores/guides'
import { ensureSanitizer, sanitizeHtml } from '@/utils/sanitizeHtml'

const route = useRoute()
const router = useRouter()
const guidesStore = useGuidesStore()

const isVideoPlaying = ref(false)
const expandedImage = ref<string | null>(null)

const slug = route.params.slug as string

// Runs only while prerendering: bakes the article into the HTML.
onServerPrefetch(async () => {
  await ensureSanitizer()
  await guidesStore.fetchGuide(slug)
})

// In the browser this refreshes the prerendered article in the background.
onMounted(() => {
  guidesStore.fetchGuide(slug)
})

const guide = computed(() => guidesStore.currentGuide)
const isVideo = computed(() => guide.value?.guide_type === 'video')

const tagList = computed(() => {
  if (!guide.value?.tags) return []
  return guide.value.tags.split(',').map(t => t.trim()).filter(Boolean)
})

const youtubeId = computed(() => {
  if (!guide.value?.youtube_url) return null
  const match = guide.value.youtube_url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/)
  return match ? match[1] : null
})

const thumbnailUrl = computed(() => {
  if (guide.value?.thumbnail_url) return guide.value.thumbnail_url
  if (youtubeId.value) return `https://img.youtube.com/vi/${youtubeId.value}/maxresdefault.jpg`
  return null
})

const formattedDate = computed(() => {
  if (!guide.value?.created_at) return ''
  return new Date(guide.value.created_at).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC' // same text in the prerendered HTML and in every browser
  })
})

const sanitizedContent = computed(() => {
  return sanitizeHtml(guide.value?.content || '')
})

const pageTitle = computed(() => `${guide.value?.title || 'Guide'} | Tennis Elbow Hub`)
const pageDescription = computed(() => guide.value?.description || (route.meta.description as string))

useHead({
  title: pageTitle,
  meta: [
    { name: 'description', content: pageDescription },
    { property: 'og:title', content: pageTitle },
    { property: 'og:description', content: pageDescription },
  ],
})

function goBack() {
  router.push({ name: 'Guides' })
}

function playVideo() {
  isVideoPlaying.value = true
}

function handleArticleClick(e: MouseEvent) {
  const target = e.target as HTMLElement
  if (target.tagName === 'IMG') {
    expandedImage.value = (target as HTMLImageElement).src
  }
}

function closeExpanded() {
  expandedImage.value = null
}
</script>

<template>
  <div class="guide-detail-view">
    <!-- Loading state -->
    <div v-if="guidesStore.loading" class="loading-container">
      <div class="loading-spinner"></div>
      <p>Loading guide...</p>
    </div>

    <!-- Error state -->
    <div v-else-if="guidesStore.error" class="error-container">
      <h2>Guide not found</h2>
      <p>{{ guidesStore.error }}</p>
      <button class="btn btn-secondary" @click="goBack"><ArrowLeft :size="16" aria-hidden="true" /> Back to Guides</button>
    </div>

    <!-- Guide content -->
    <article v-else-if="guide" class="guide-article">
      <!-- Back link -->
      <button class="btn btn-secondary" @click="goBack"><ArrowLeft :size="16" aria-hidden="true" /> Back to Guides</button>

      <!-- Video Player / Header Image -->
      <div v-if="isVideo" class="video-container">
        <button v-if="!isVideoPlaying" type="button" class="video-thumbnail" :aria-label="`Play video: ${guide.title}`" @click="playVideo">
          <img v-if="thumbnailUrl" :src="thumbnailUrl" alt="" class="thumbnail-img" />
          <span class="play-overlay">
            <span class="play-button">
              <Play :size="40" fill="currentColor" aria-hidden="true" />
            </span>
          </span>
        </button>
        <div v-else class="video-embed">
          <iframe
            :src="`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`"
            title="YouTube video player"
            frameborder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen
          ></iframe>
        </div>
      </div>

      <div v-else-if="thumbnailUrl" class="header-image">
        <img :src="thumbnailUrl" :alt="guide.title" />
      </div>

      <!-- Article Header -->
      <header class="article-header">
        <div class="article-tags" v-if="tagList.length">
          <span v-for="tag in tagList" :key="tag" class="tag-pill" :class="tag.toLowerCase()">
            {{ tag }}
          </span>
          <span class="type-badge" :class="guide.guide_type">
            {{ isVideo ? 'Video' : 'Article' }}
          </span>
        </div>
        <h1 class="article-title">{{ guide.title }}</h1>
        <div class="article-meta">
          <span class="meta-author">By <strong>{{ guide.author_name }}</strong></span>
          <span class="meta-divider">·</span>
          <span class="meta-date">{{ formattedDate }}</span>
        </div>
        <p v-if="guide.description" class="article-description">{{ guide.description }}</p>
      </header>

      <!-- Written content -->
      <div v-if="!isVideo && guide.content" class="article-body" v-html="sanitizedContent" @click="handleArticleClick"></div>
    </article>

    <!-- Image Lightbox -->
    <Transition name="lightbox-fade">
      <div v-if="expandedImage" class="lightbox-overlay" @click="closeExpanded">
        <button class="lightbox-close" @click="closeExpanded" aria-label="Close expanded image"><X :size="20" aria-hidden="true" /></button>
        <img :src="expandedImage" class="lightbox-img" alt="Expanded view" @click.stop />
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.guide-detail-view {
  max-width: 800px;
  margin: 0 auto;
  min-height: 100%;
}

.loading-container,
.error-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 400px;
  color: var(--color-text-secondary);
  gap: var(--space-4);
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 3px solid var(--color-border);
  border-top-color: var(--color-brand-primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* Back button */

/* Video */
.video-container {
  border-radius: var(--radius-lg);
  overflow: hidden;
  margin-bottom: var(--space-6);
}

.video-thumbnail {
  display: block;
  width: 100%;
  padding: 0;
  position: relative;
  aspect-ratio: 16 / 9;
  cursor: pointer;
  overflow: hidden;
}

.thumbnail-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.play-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.3);
}

.play-button {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.9);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background-color var(--transition-fast);
}

.play-button svg {
  color: var(--color-text-inverse);
  margin-left: var(--space-1); /* a triangle looks off centre without it */
}

.video-thumbnail:hover .play-button {
  background: rgba(255, 255, 255, 1);
}

.video-embed {
  position: relative;
  aspect-ratio: 16 / 9;
}

.video-embed iframe {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

/* Header image for written guides */
.header-image {
  border-radius: var(--radius-lg);
  overflow: hidden;
  margin-bottom: var(--space-6);
}

.header-image img {
  width: 100%;
  height: auto;
  /* Same crop as the guide cards. Reserves the space before the image loads. */
  aspect-ratio: 16 / 9;
  object-fit: cover;
  display: block;
}

/* Article Header */
.article-header {
  margin-bottom: var(--space-8);
  padding-bottom: var(--space-6);
  border-bottom: 1px solid var(--color-border);
}

.article-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
}

.tag-pill {
  display: inline-block;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-sm);
  text-transform: uppercase;
  letter-spacing: var(--letter-spacing-wide);
}

.tag-pill.xkt { background: var(--color-tag-xkt-bg); color: var(--color-tag-xkt); }
.tag-pill.wtsl { background: var(--color-tag-wtsl-bg); color: var(--color-tag-wtsl); }
.tag-pill.gameplay { background: var(--color-tag-gameplay-bg); color: var(--color-tag-gameplay); }
.tag-pill:not(.xkt):not(.wtsl):not(.gameplay) {
  background: var(--color-bg-tertiary);
  color: var(--color-text-primary);
}

.type-badge {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
}

.type-badge.video { background: var(--color-bg-tertiary); color: var(--color-text-primary); }
.type-badge.written { background: var(--color-bg-tertiary); color: var(--color-text-primary); }

.article-meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  margin-bottom: var(--space-3);
}

.meta-divider {
}

.article-description {
  font-size: var(--font-size-lg);
  color: var(--color-text-secondary);
  line-height: var(--line-height-normal);
  margin: 0;
}

/* Article Body (rendered HTML) */
.article-body {
  color: var(--color-text-primary);
  font-size: var(--font-size-base);
  line-height: var(--line-height-relaxed);
}

.article-body :deep(h2) {
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
  margin: var(--space-8) 0 var(--space-3);
  color: var(--color-text-primary);
}

.article-body :deep(h3) {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
  margin: var(--space-6) 0 var(--space-2);
  color: var(--color-text-primary);
}

.article-body :deep(p) {
  margin: var(--space-3) 0;
}

.article-body :deep(a) {
  color: var(--color-brand-primary);
  text-decoration: underline;
}

.article-body :deep(a:hover) {
  color: var(--color-accent-hover);
}

.article-body :deep(img) {
  max-width: 100%;
  border-radius: var(--radius-lg);
  margin: var(--space-6) 0;
  box-shadow: var(--shadow-md);
  cursor: zoom-in;
  animation: img-fade-in 0.4s ease;
}

@keyframes img-fade-in {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: translateY(0); }
}

.article-body :deep(ul),
.article-body :deep(ol) {
  padding-left: var(--space-6);
  margin: var(--space-3) 0;
}

.article-body :deep(li) {
  margin: var(--space-1) 0;
}

.article-body :deep(blockquote) {
  border: 1px solid var(--color-border);
  padding: var(--space-4) var(--space-4);
  margin: var(--space-6) 0;
  background: var(--color-bg-secondary);
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
  font-style: italic;
}

.article-body :deep(pre) {
  background: var(--color-bg-secondary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-4);
  overflow-x: auto;
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
  margin: var(--space-6) 0;
}

.article-body :deep(code) {
  background: var(--color-bg-secondary);
  padding: 2px var(--space-2);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
}

.article-body :deep(pre code) {
  background: none;
  padding: 0;
}

/* Responsive */
@media (max-width: 640px) {

  .article-meta {
    flex-wrap: wrap;
  }
}

/* Lightbox */
.lightbox-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: var(--space-6);
  cursor: zoom-out;
}

.lightbox-img {
  max-width: 90vw;
  max-height: 85vh;
  border-radius: var(--radius-lg);
  box-shadow: 0 8px 40px rgba(0, 0, 0, 0.5);
  object-fit: contain;
}

.lightbox-close {
  position: absolute;
  top: 20px;
  right: 24px;
  background: rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(6px);
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: #fff;
  font-size: var(--font-size-lg);
  width: 40px;
  height: 40px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s ease;
}

.lightbox-close:hover {
  background: rgba(255, 255, 255, 0.25);
}

.lightbox-fade-enter-active,
.lightbox-fade-leave-active {
  transition: opacity 0.25s ease;
}

.lightbox-fade-enter-from,
.lightbox-fade-leave-to {
  opacity: 0;
}

.guide-article > .btn {
  margin-bottom: var(--space-4);
}
</style>
