<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Eye, EyeOff } from 'lucide-vue-next'

const email = defineModel<string>('email', { required: true })
const secret = defineModel<string>('secret', { required: true })
const props = defineProps<{
  creating?: boolean
  disabled?: boolean
  invalidEmail?: boolean
  lookup?: boolean
  showErrors?: boolean
}>()
const { t } = useI18n()
const emailId = 'ug-order-email'
const keyId = 'ug-order-key'
const emailHelpId = emailId + '-help'
const keyHelpId = keyId + '-help'
const keyErrorId = keyId + '-error'
const show = ref(false)
const emailInput = ref<HTMLInputElement>()
const emailEdited = ref(false)
const keyEdited = ref(false)
const nonBlank = '.*\\S.*'
const emailError = computed(() => {
  if (!emailEdited.value && !props.showErrors) return ''
  if (!email.value) return t('unigift.lookupExtra.needEmail')
  return props.invalidEmail || (props.lookup && emailInput.value?.validity.typeMismatch) ? t('error.email_invalid') : ''
})
const keyErrorText = computed(() => {
  if (!keyEdited.value && !props.showErrors) return ''
  if (!secret.value.trim()) return t('unigift.lookupExtra.needKey')
  if (props.creating && Array.from(secret.value.trim()).length < 6) return t('checkout.errors.guestPasswordTooShort')
  return ''
})

function hideSecret() { show.value = false }
function handleVisibility() { if (document.hidden) hideSecret() }
onMounted(() => {
  document.addEventListener('visibilitychange', handleVisibility)
  window.addEventListener('pagehide', hideSecret)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', handleVisibility)
  window.removeEventListener('pagehide', hideSecret)
})

watch([secret, () => props.disabled], ([value, disabled]) => {
  if (!value || disabled) show.value = false
})
watch([email, secret], ([address, value]) => {
  if (!address && !value) emailEdited.value = keyEdited.value = false
})
</script>

<template>
  <div class="uo-fieldset">
    <div class="uo-field">
      <label :for="emailId">{{ creating ? t('unigift.orders.contact') : t('guestOrders.emailPlaceholder') }}</label>
      <input :id="emailId" ref="emailInput" v-model.trim="email" type="email" inputmode="email" autocomplete="email"
        autocapitalize="off" autocorrect="off" :spellcheck="false" required :disabled="disabled"
        @blur="emailEdited = true" @invalid="emailEdited = true" :aria-invalid="emailError ? 'true' : undefined"
        :aria-describedby="emailError || creating ? emailHelpId : undefined" />
      <span v-if="emailError" :id="emailHelpId" class="uo-error" role="alert">{{ emailError }}</span>
      <span v-else-if="creating" :id="emailHelpId" class="uo-note">{{ t('unigift.orders.emailHelp') }}</span>
    </div>
    <div class="uo-field">
      <label :for="keyId">{{ t('guestOrders.passwordPlaceholder') }}</label>
      <div class="uo-reveal">
        <input :id="keyId" v-model="secret" :type="show ? 'text' : 'password'"
          :autocomplete="props.creating ? 'new-password' : 'current-password'" autocapitalize="off" :spellcheck="false"
          :placeholder="creating ? t('unigift.orders.passwordHint') : ''" :disabled="disabled" required :minlength="creating ? 6 : undefined"
          :pattern="lookup ? nonBlank : undefined" autocorrect="off" :aria-invalid="keyErrorText ? 'true' : undefined"
          :aria-describedby="keyErrorText ? keyErrorId : (creating ? keyHelpId : undefined)" @blur="keyEdited = true" @invalid="keyEdited = true" />
        <button type="button" class="uo-icon-button" :disabled="disabled" @click="show = !show"
          :aria-controls="keyId" :aria-label="show ? t('unigift.lookupExtra.hideKey') : t('unigift.lookupExtra.showKey')">
          <component :is="show ? EyeOff : Eye" :size="18" aria-hidden="true" />
        </button>
      </div>
      <span v-if="keyErrorText" :id="keyErrorId" class="uo-error" role="alert">{{ keyErrorText }}</span>
      <span v-else-if="creating" :id="keyHelpId" class="uo-note">{{ t('unigift.orders.passwordHint') }}</span>
    </div>
    <slot />
  </div>
</template>
