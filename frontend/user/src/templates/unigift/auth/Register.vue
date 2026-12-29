<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown } from 'lucide-vue-next'
import TurnstileCaptcha from '../../../components/captcha/TurnstileCaptcha.vue'
import { useRegister } from '../../../composables/useRegister'
import AuthShell from '../components/AuthShell.vue'
import AuthPassword from '../components/AuthPassword.vue'
import AuthImageCaptcha from '../components/AuthImageCaptcha.vue'
import AuthEmailCode from '../components/AuthEmailCode.vue'

const { t } = useI18n()
const {
  userAuthStore, brandSiteName, email, emailLocalPart, selectedEmailDomain, password, code, agreed, inviteCode,
  inviteOnlyEnabled, loginLink, passwordStrength, error, sending, countdown,
  captchaPayload, turnstileToken, imageCaptchaRef, turnstileRef, captchaProvider, sendCodeCaptchaEnabled, turnstileSiteKey,
  registrationEnabled, emailVerificationEnabled, emailDomainAllowlistEnabled, allowedEmailDomains, emailDomainSelectionRequired,
  touchRegistrationEmail, formValidation, handleCaptchaConfigStale, handleSendCode, handleRegister,
} = useRegister()
const formError = ref<HTMLElement>()
const registrationForm = ref<HTMLFormElement>()
watch(error, message => {
  if (message) void nextTick(() => formError.value?.focus())
}, { flush: 'post' })
async function submitRegister() {
  await handleRegister()
  await nextTick()
  if (!error.value) registrationForm.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}
void imageCaptchaRef
void turnstileRef
watch([email, emailLocalPart, selectedEmailDomain], () => {
  if (formValidation.hasError('email')) touchRegistrationEmail()
})
watch(password, value => { if (formValidation.hasError('password')) formValidation.validateField('password', value) })
</script>

<template>
  <AuthShell :brand="brandSiteName" :title="t('auth.register.create')"
    :subtitle="registrationEnabled ? t('unigift.authV3.registerIntro') : undefined">
    <p v-if="!registrationEnabled" role="status" class="ug-access__hint">{{ t('auth.register.registrationDisabled') }}</p>
    <form v-else ref="registrationForm" class="ug-access__form" :aria-busy="userAuthStore.loading" @submit.prevent="submitRegister">
      <div v-if="inviteOnlyEnabled" class="ug-access__field">
        <label for="ug-access-invite">{{ t('auth.invite.codeLabel') }}</label>
        <input id="ug-access-invite" v-model.trim="inviteCode" required type="text" autocomplete="off" enterkeyhint="next" autocapitalize="off" autocorrect="off"
          :spellcheck="false" :placeholder="t('auth.invite.codePlaceholder')" aria-describedby="ug-access-invite-help" />
        <p class="ug-access__hint" id="ug-access-invite-help">{{ t('auth.invite.registerHint') }}</p>
      </div>
      <div class="ug-access__field">
        <label for="ug-access-email">{{ t('auth.register.emailLabel') }}</label>
        <div v-if="emailDomainSelectionRequired" class="ug-access__address">
          <input id="ug-access-email" v-model.trim="emailLocalPart" required type="text" autocomplete="username" enterkeyhint="next"
            autocapitalize="off" autocorrect="off" :spellcheck="false" :placeholder="t('auth.register.emailLocalPlaceholder')"
            :aria-invalid="formValidation.hasError('email')" aria-describedby="ug-access-email-help" @blur="touchRegistrationEmail" />
          <div class="ug-access__domain">
            <select v-model="selectedEmailDomain" :aria-label="t('unigift.authV3.domain')" @change="touchRegistrationEmail">
              <option v-for="domain in allowedEmailDomains" :key="domain" :value="domain">@{{ domain }}</option>
            </select>
            <ChevronDown :size="16" aria-hidden="true" />
          </div>
        </div>
        <input v-else id="ug-access-email" v-model.trim="email" name="email" type="email" required inputmode="email" enterkeyhint="next" autocomplete="email"
          autocorrect="off" autocapitalize="off" :spellcheck="false" :placeholder="t('auth.register.emailPlaceholder')"
          :aria-invalid="formValidation.hasError('email')"
          :aria-describedby="formValidation.hasError('email') || emailDomainAllowlistEnabled ? 'ug-access-email-help' : undefined"
          @blur="touchRegistrationEmail" />
        <p v-if="formValidation.hasError('email')" id="ug-access-email-help" class="ug-access__error" role="alert">{{ formValidation.getError('email') }}</p>
        <p v-else-if="emailDomainAllowlistEnabled" id="ug-access-email-help" class="ug-access__hint">
          {{ t(emailDomainSelectionRequired ? 'auth.register.emailDomainSelectHint' : 'auth.register.noAllowedEmailDomainsHint') }}
        </p>
      </div>
      <AuthPassword v-model="password" creating :busy="userAuthStore.loading" :strength="passwordStrength"
        :label="t('auth.register.passwordLabel')" :placeholder="t('auth.register.passwordPlaceholder')"
        :error="formValidation.getError('password')" @blur="formValidation.touchField('password', password)" />
      <template v-if="emailVerificationEnabled">
        <AuthImageCaptcha v-if="sendCodeCaptchaEnabled && captchaProvider === 'image'" ref="imageCaptchaRef"
          v-model="captchaPayload" :disabled="sending || countdown > 0" @config-stale="handleCaptchaConfigStale" />
        <div v-else-if="sendCodeCaptchaEnabled && captchaProvider === 'turnstile'" class="ug-access__challenge">
          <TurnstileCaptcha ref="turnstileRef" v-model="turnstileToken" :site-key="turnstileSiteKey" />
        </div>
        <AuthEmailCode v-model="code" :countdown="countdown" :busy="sending || userAuthStore.loading"
          :placeholder="t('auth.register.codePlaceholder')" @send="handleSendCode" />
      </template>
      <label class="ug-access__check ug-access__agreement">
        <input v-model="agreed" type="checkbox" required />
        <span>{{ t('auth.register.agreementPrefix') }}<RouterLink to="/privacy" target="_blank" rel="noopener noreferrer">{{ t('footer.privacy') }}</RouterLink>{{ t('auth.register.agreementAnd') }}<RouterLink to="/terms" target="_blank" rel="noopener noreferrer">{{ t('footer.terms') }}</RouterLink></span>
      </label>
      <p v-if="error" ref="formError" class="ug-access__error" role="alert" tabindex="-1">{{ error }}</p>
      <button type="submit" class="ug-button" :disabled="userAuthStore.loading || !agreed">
        {{ t(userAuthStore.loading && !sending ? 'auth.register.creating' : 'auth.register.create') }}
      </button>
    </form>
    <template #links><RouterLink class="ug-link" :to="loginLink">{{ t('unigift.authV3.member') }}</RouterLink></template>
  </AuthShell>
</template>
