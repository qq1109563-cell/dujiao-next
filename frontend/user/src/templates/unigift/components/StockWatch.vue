<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bell, BellRing } from 'lucide-vue-next'
import { useStockWatch } from '../useStockWatch'
const props = defineProps<{ slug: string; prominent?: boolean }>()
const store = useStockWatch()
const { t } = useI18n()
const saved = computed(() => store.watched.includes(props.slug))
</script>

<template>
  <div class="ug-watch" :class="{ 'ug-watch--prominent': prominent }">
    <button type="button" :aria-pressed="saved" @click="store.toggle(slug)">
      <component :is="saved ? BellRing : Bell" :size="15" aria-hidden="true" />{{ t(saved ? 'unigift.watching' : 'unigift.watch') }}
    </button>
    <p v-if="saved" role="status">{{ t(store.sessionOnly ? 'unigift.temporary' : 'unigift.watchInfo') }}</p>
  </div>
</template>

<style scoped>
.ug-watch button { min-height: 44px; display: inline-flex; align-items: center; gap: 6px; color: var(--ug-accent); font-weight: 510; font-size: 14px; }
.ug-watch--prominent button { min-height: 44px; padding-inline: 16px; border-radius: 999px; color: #fff; background: var(--ug-accent); font-weight: 620; box-shadow: 0 5px 16px #6739cf26; }
.ug-watch p { font-size: 13px; color: var(--ug-muted); max-width: 42ch; line-height: 1.6; margin: 2px 0 6px; }
.ug-watch button:hover { text-decoration: underline; text-underline-offset: 4px; }
@media (hover:hover) { .ug-watch--prominent button:hover { color: #fff; background: #5527b7; text-decoration: none; } }
@media (max-width: 760px) and (max-height: 765px) { .ug-watch button { font-size: 13px; } .ug-watch--prominent button { min-height: 44px; } }
</style>

