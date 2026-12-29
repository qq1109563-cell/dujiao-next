<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import TurnstileCaptcha from '../../../components/captcha/TurnstileCaptcha.vue'
import { useForgot } from '../../../composables/useForgot'
import AuthEmailCode from '../components/AuthEmailCode.vue'
import AuthImageCaptcha from '../components/AuthImageCaptcha.vue'
import AuthPassword from '../components/AuthPassword.vue'
import AuthShell from '../components/AuthShell.vue'

const { t } = useI18n()
const {
  userAuthStore, brandSiteName, emailVerificationEnabled, email, code, newPassword, error, sending, countdown,
  captchaPayload, turnstileToken, imageCaptchaRef, turnstileRef, captchaProvider, sendCodeCaptchaEnabled, turnstileSiteKey,
  handleCaptchaConfigStale, handleSendCode, handleReset,
} = useForgot()
void imageCaptchaRef
void turnstileRef
const address = ref<HTMLInputElement>()
const formError = ref<HTMLElement>()
watch(error, message => {
  if (message) void nextTick(() => formError.value?.focus())
}, { flush: 'post' })
function sendCode() {
  if (address.value?.reportValidity()) void handleSendCode()
}
</script>

<template>
  <AuthShell :brand="brandSiteName" :title="t('auth.forgot.title')" :subtitle="emailVerificationEnabled ? t('auth.forgot.subtitle') : undefined">
    <p v-if="!emailVerificationEnabled" role="status" class="ug-access__hint">{{ t('auth.forgot.disabled') }}</p>
    <form v-else class="ug-access__form" :aria-busy="userAuthStore.loading" @submit.prevent="handleReset">
      <div class="ug-access__field">
        <label for="ug-access-email">{{ t('auth.forgot.emailLabel') }}</label>
        <input id="ug-access-email" ref="address" v-model.trim="email" name="email" type="email" required autocomplete="email"
          inputmode="email" enterkeyhint="next" autocorrect="off" autocapitalize="off" :spellcheck="false" :placeholder="t('auth.forgot.emailPlaceholder')" />
      </div>
      <AuthImageCaptcha v-if="sendCodeCaptchaEnabled && captchaProvider === 'image'" ref="imageCaptchaRef"
        v-model="captchaPayload" :disabled="sending || countdown > 0" @config-stale="handleCaptchaConfigStale" />
      <div v-else-if="sendCodeCaptchaEnabled && captchaProvider === 'turnstile'" class="ug-access__challenge">
        <TurnstileCaptcha ref="turnstileRef" v-model="turnstileToken" :site-key="turnstileSiteKey" />
      </div>
      <AuthEmailCode v-model="code" :countdown="countdown" :busy="sending || userAuthStore.loading"
        :placeholder="t('auth.forgot.codePlaceholder')" @send="sendCode" />
      <AuthPassword v-model="newPassword" creating :busy="userAuthStore.loading" :label="t('auth.forgot.newPasswordLabel')"
        :placeholder="t('auth.forgot.newPasswordPlaceholder')" />
      <p v-if="error" ref="formError" class="ug-access__error" role="alert" tabindex="-1">{{ error }}</p>
      <button type="submit" class="ug-button" :disabled="userAuthStore.loading">
        {{ t(userAuthStore.loading && !sending ? 'auth.forgot.submitting' : 'auth.forgot.submit') }}
      </button>
    </form>
    <template #links><RouterLink class="ug-link" to="/auth/login">{{ t('auth.forgot.backLogin') }}</RouterLink></template>
  </AuthShell>
</template>
