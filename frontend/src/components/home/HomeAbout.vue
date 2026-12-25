<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <div class="about">
    <section>
      <h2>What is Tennis Elbow 4?</h2>
      <p>
        Tennis Elbow 4 is a tennis simulation made by ManaGames. It has a career mode, online singles
        and doubles with an ELO rating that pairs players of similar level, and mods that add real
        players, tournaments and surfaces.
      </p>
    </section>

    <section>
      <h2>Frequently asked questions</h2>
      <div class="faq-list">
        <details class="faq-item" open>
          <summary>How do the live scores work?</summary>
          <p>
            The site reads the online match list of Tennis Elbow 4 every few seconds. When a
            player opens a match, it appears on the board with the score, both ELO ratings, the
            surface and how long it has been going.
          </p>
        </details>

        <details class="faq-item">
          <summary>How do I upload a match log for analysis?</summary>
          <p>
            After you play online, the game saves an HTML match log in your profile folder. Open
            <RouterLink to="/analysis">Match analysis</RouterLink>, choose the file and select
            the names you play with. You get the statistics of every match in it.
          </p>
        </details>

        <details class="faq-item">
          <summary>What are the XKT and WTSL tours?</summary>
          <p>
            They are competitive tours run by the community, with scheduled tournaments and
            season rankings. <RouterLink to="/online-tours">Online tours</RouterLink> explains
            the rules, the schedule and how to join each one.
          </p>
        </details>

        <details class="faq-item">
          <summary>Is Tennis Elbow Hub free to use?</summary>
          <p>
            Yes. Live scores, match analysis, tours and guides are free for everyone. You can
            support the site with the Ko-fi button.
          </p>
        </details>

        <details class="faq-item">
          <summary>Does Tennis Elbow Hub store my data?</summary>
          <p>
            You can use live scores, match analysis and guides without an account. An account
            stores your display name and email address, and you need one to upload outfits.
            Uploaded match logs are read by our server to produce your statistics and are not
            saved. If you accept cookies, we use Google Analytics for usage statistics and
            Google AdSense for advertising. See the <RouterLink to="/privacy-policy">privacy
            policy</RouterLink>.
          </p>
        </details>
      </div>
    </section>
  </div>
</template>

<style scoped>
.about {
  display: grid;
  gap: var(--gap-section) var(--gap-block);
}

.about section > p {
  margin-top: var(--gap-group);
  max-width: 68ch;
  line-height: var(--line-height-relaxed);
}

.faq-list {
  display: grid;
  gap: 2px;
  margin-top: var(--gap-group);
}

.faq-item {
  background: var(--color-bg-card);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.faq-item summary {
  padding: var(--pad-card);
  min-height: 56px;
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
  cursor: pointer;
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--gap-group);
  transition: background-color var(--transition-fast);
}

.faq-item summary:hover {
  background: var(--color-bg-secondary);
}

.faq-item summary::after {
  content: '+';
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-normal);
  color: var(--color-text-muted);
}

.faq-item[open] summary::after {
  content: '\2212';
}

.faq-item summary::-webkit-details-marker {
  display: none;
}

.faq-item p {
  padding: 0 var(--pad-card) var(--pad-card);
  max-width: 70ch;
  font-size: var(--font-size-base);
  color: var(--color-text-secondary);
  line-height: var(--line-height-relaxed);
}

.faq-item a {
  color: var(--color-text-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

@media (min-width: 1025px) {
  .about {
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  }
}
</style>
