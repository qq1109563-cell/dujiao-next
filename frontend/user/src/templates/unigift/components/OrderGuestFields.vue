<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Eye, EyeOff } from 'lucide-vue-next'

const email = defineModel<string>('email', { required: true })
const secret = defineModel<string>('secret', { required: true })
const props = defineProps<{ creating?: boolean; disabled?: boolean; invalidEmail?: boolean }>()
const { t } = useI18n()
const show = ref(false)
const edited = ref(false)
</script>

<template>
  <div class="uo-fieldset">
    <label class="uo-field">
      {{ creating ? t('unigift.orders.contact') : t('guestOrders.emailPlaceholder') }}
      <input v-model.trim="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off"
        :spellcheck="false" required :disabled="disabled" @blur="edited = true"
        :aria-invalid="edited && !!email && !!invalidEmail" />
      <span v-if="edited && email && invalidEmail" class="uo-error" role="alert">{{ t('error.email_invalid') }}</span>
      <span v-else-if="creating" class="uo-note">{{ t('unigift.orders.emailHelp') }}</span>
    </label>
    <div class="uo-field">
      <label for="ug-order-key">{{ t('guestOrders.passwordPlaceholder') }}</label>
      <div class="uo-reveal">
        <input id="ug-order-key" v-model="secret" :type="show ? 'text' : 'password'"
          :autocomplete="props.creating ? 'new-password' : 'current-password'" autocapitalize="off" :spellcheck="false"
          :placeholder="creating ? t('unigift.orders.passwordHint') : ''" :disabled="disabled" required />
        <button type="button" class="uo-icon-button" :disabled="disabled" @click="show = !show"
          :aria-label="show ? t('unigift.orders.hide') : t('unigift.orders.show')">
          <component :is="show ? EyeOff : Eye" :size="18" aria-hidden="true" />
        </button>
      </div>
    </div>
    <slot />
  </div>
</template>
