<template>
  <div class="brand" :class="{ 'brand--lg': large }">
    <svg class="brand__mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="15.25" stroke="currentColor" stroke-opacity=".28" stroke-width="1" />
      <ellipse
        cx="20"
        cy="20"
        rx="18.5"
        ry="7.2"
        transform="rotate(-28 20 20)"
        stroke="var(--amber)"
        stroke-opacity=".7"
        stroke-width="1"
      />
      <path
        d="M20 4.5c1.55 7.9 4.1 10.45 12 12-7.9 1.55-10.45 4.1-12 12-1.55-7.9-4.1-10.45-12-12 7.9-1.55 10.45-4.1 12-12Z"
        fill="currentColor"
      />
      <circle cx="32.9" cy="11.4" r="1.7" fill="var(--amber)" />
    </svg>
    <div class="brand__text">
      <span class="brand__name">Open Sky</span>
      <span class="brand__sub">Celestial atlas</span>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ large?: boolean }>();
</script>

<style scoped>
.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--paper);
  user-select: none;
}
.brand__mark {
  width: 30px;
  height: 30px;
  flex: none;
  color: #f4efe3;
  filter: drop-shadow(0 0 10px rgba(246, 193, 119, 0.22));
}
.brand__text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1;
}
.brand__name {
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 750;
  letter-spacing: 0.27em;
  text-transform: uppercase;
  color: #f7f3e9;
}
.brand__sub {
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--faint);
}
.brand--lg .brand__mark {
  width: 36px;
  height: 36px;
}
.brand--lg .brand__name {
  font-size: 14px;
  letter-spacing: 0.3em;
}
.brand--lg .brand__sub {
  font-size: 8.5px;
}
</style>
