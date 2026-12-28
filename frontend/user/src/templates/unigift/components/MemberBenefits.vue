<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Crown } from 'lucide-vue-next'
import type { usePersonalCenter } from '../../../composables/usePersonalCenter'
import { getImageUrl } from '../../../utils/image'

const props = defineProps<{ center: ReturnType<typeof usePersonalCenter> }>()
const { t, locale } = useI18n()
const { userProfileStore: profile, levelName, isImagePath, visibleExclusivePriceItems, hasMoreExclusivePrices,
  exclusivePriceExpanded, toggleExclusivePrices } = props.center
function discount(rate?: number) {
  if (!rate || rate >= 100) return t('personalCenter.memberLevel.noDiscount')
  return t('unigift.memberV3.savings', { n: Number((locale.value === 'en-US' ? 100 - rate : rate / 10).toFixed(2)) })
}
const progress = computed(() => {
  const p = profile.upgradeProgress
  if (!p) return []
  return [
    { label: t('personalCenter.memberLevel.rechargeProgress'), value: p.recharged, target: p.rechargeThreshold },
    { label: t('personalCenter.memberLevel.spendProgress'), value: p.spent, target: p.spendThreshold },
  ].filter(item => item.target > 0 && Number.isFinite(item.value))
})
</script>

<template>
  <section v-if="profile.memberLevels.length" class="um-level um-surface">
    <div class="um-line">
      <h2>
        <img v-if="profile.currentLevel && isImagePath(profile.currentLevel.icon)" :src="getImageUrl(profile.currentLevel.icon)" alt="" />
        <Crown v-else :size="20" aria-hidden="true" />
        {{ levelName(profile.currentLevel) }}
      </h2>
      <span class="um-muted">{{ t('personalCenter.memberLevel.discountRate') }} · {{ discount(profile.currentLevel?.discount_rate) }}</span>
    </div>
    <template v-if="profile.nextLevel">
      <div class="um-line um-muted"><span>{{ t('personalCenter.memberLevel.nextLevel') }} · {{ levelName(profile.nextLevel) }}</span><span>{{ discount(profile.nextLevel.discount_rate) }}</span></div>
      <label v-for="item in progress" :key="item.label">
        <span class="um-line">{{ item.label }}<span>{{ item.value.toFixed(2) }} / {{ Number(item.target).toFixed(2) }}</span></span>
        <progress :value="item.value" :max="item.target" />
      </label>
    </template>
    <span v-else-if="profile.currentLevel" class="um-success">{{ t('personalCenter.memberLevel.highestLevel') }}</span>
  </section>
  <section v-if="visibleExclusivePriceItems.length" class="um-special um-surface">
    <h2>{{ t('personalCenter.exclusivePrice.title') }}</h2>
    <p class="um-muted">{{ t('personalCenter.exclusivePrice.hint') }}</p>
    <ul>
      <li v-for="item in visibleExclusivePriceItems" :key="item.key" class="um-line">
        <div>
          <RouterLink v-if="item.to" :to="item.to" class="ug-link">{{ item.title }}</RouterLink>
          <span v-else>{{ item.title }}</span>
          <p v-if="item.skuText" class="um-muted">{{ item.skuText }}</p>
          <p v-if="item.unavailable" class="um-muted">{{ t('personalCenter.exclusivePrice.unavailable') }}</p>
        </div>
        <strong>{{ item.priceText }}</strong>
      </li>
    </ul>
    <button v-if="hasMoreExclusivePrices" type="button" class="ug-link" :aria-expanded="exclusivePriceExpanded" @click="toggleExclusivePrices">
      {{ exclusivePriceExpanded ? t('personalCenter.exclusivePrice.collapse') : t('personalCenter.exclusivePrice.showAll', { n: profile.myProductPrices.length }) }}
    </button>
  </section>
</template>
