<template>
  <div class="toast-stack" aria-live="polite" aria-atomic="false">
    <TransitionGroup name="toast">
      <button
        v-for="t in state.toasts"
        :key="t.id"
        class="toast"
        :class="`toast--${t.tone || 'info'}`"
        type="button"
        title="Dismiss"
        @click="store.dismissToast(t.id)"
      >
        <span class="toast__icon">
          <AlertTriangle v-if="t.tone === 'warn'" :size="14" :stroke-width="1.9" />
          <CheckCircle2 v-else-if="t.tone === 'ok'" :size="14" :stroke-width="1.9" />
          <Info v-else :size="14" :stroke-width="1.9" />
        </span>
        <span class="toast__text">{{ t.message }}</span>
        <X :size="13" :stroke-width="1.8" class="toast__close" />
      </button>
    </TransitionGroup>
  </div>
</template>

<script setup lang="ts">
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-vue-next';
import { useSky } from '../store/sky';

const store = useSky();
const { state } = store;
</script>

<style scoped>
.toast-stack {
  position: fixed;
  left: 50%;
  bottom: calc(92px + env(safe-area-inset-bottom, 0px));
  z-index: 58;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: min(520px, calc(100vw - 24px));
  pointer-events: none;
}
.toast {
  pointer-events: auto;
  display: flex;
  align-items: flex-start;
  gap: 9px;
  max-width: 100%;
  padding: 10px 11px 10px 12px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.13);
  background: rgba(10, 15, 28, 0.9);
  backdrop-filter: blur(20px) saturate(1.25);
  -webkit-backdrop-filter: blur(20px) saturate(1.25);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.07);
  color: #dfe5f1;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease;
}
.toast:hover {
  background: rgba(15, 21, 38, 0.96);
  border-color: rgba(255, 255, 255, 0.22);
}
.toast__icon {
  flex: none;
  display: inline-flex;
  margin-top: 1px;
  color: var(--ice);
}
.toast--warn .toast__icon {
  color: var(--amber);
}
.toast--ok .toast__icon {
  color: #97e4aa;
}
.toast--warn {
  border-color: rgba(246, 193, 119, 0.24);
}
.toast__text {
  flex: 1;
  font-size: 12px;
  line-height: 1.5;
  font-weight: 480;
  color: #dfe5f1;
}
.toast__close {
  flex: none;
  margin-top: 3px;
  color: #7e8ba5;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.25s ease, transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.97);
}
.toast-move {
  transition: transform 0.25s ease;
}
@media (max-width: 760px) {
  .toast-stack {
    bottom: auto;
    top: calc(104px + env(safe-area-inset-top, 0px));
    width: calc(100vw - 20px);
  }
  .toast-enter-from,
  .toast-leave-to {
    transform: translateY(-8px) scale(0.97);
  }
}
</style>
