<template>
  <div class="rounded-2xl border bg-card p-7 shadow-sm">
    <PanelHeading :title="t('personalCenter.profile.title')" :description="t('personalCenter.profile.subtitle')" :icon="UserCircle">
      <template #actions>
        <Badge variant="accent" size="sm">{{ t('personalCenter.tabs.profile') }}</Badge>
      </template>
    </PanelHeading>

    <Alert v-if="profileAlert" class="mb-5" :variant="pageAlertVariant(profileAlert.level)" :class="pageAlertToneClass(profileAlert.level)">
      <AlertDescription>{{ profileAlert.message }}</AlertDescription>
    </Alert>

    <Alert v-if="!userProfileStore.profile && userProfileStore.profileError" class="mb-5" variant="destructive">
      <AlertDescription>{{ userProfileStore.profileError }}</AlertDescription>
      <Button type="button" variant="outline" size="sm" class="mt-3" :disabled="userProfileStore.loadingProfile" @click="retryLoadProfile">
        {{ t('errorBoundary.retry') }}
      </Button>
    </Alert>

    <form class="space-y-6" @submit.prevent="handleSaveProfile">
      <div class="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div class="md:col-span-2">
          <Label :for="emailId" class="mb-2 block">{{ t('personalCenter.profile.emailLabel') }}</Label>
          <Input :id="emailId" :model-value="userProfileStore.profile?.email || ''" disabled class="h-11" />
        </div>

        <div>
          <Label :for="nicknameId" class="mb-2 block">{{ t('personalCenter.profile.nicknameLabel') }}</Label>
          <Input
            :id="nicknameId"
            v-model="profileForm.nickname"
            :placeholder="t('personalCenter.profile.nicknamePlaceholder')"
            maxlength="32"
            class="h-11"
          />
        </div>

        <div>
          <Label :for="localeId" class="mb-2 block">{{ t('personalCenter.profile.localeLabel') }}</Label>
          <Select v-model="profileForm.locale">
            <SelectTrigger :id="localeId" class="h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="zh-CN">简体中文</SelectItem>
              <SelectItem value="zh-TW">繁體中文</SelectItem>
              <SelectItem value="en-US">English</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div class="flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p class="text-xs text-muted-foreground">{{ t('personalCenter.profile.subtitle') }}</p>
        <Button type="submit" :disabled="userProfileStore.savingProfile" class="h-11 font-bold">
          {{ userProfileStore.savingProfile ? t('personalCenter.profile.saving') : t('personalCenter.profile.save') }}
        </Button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { UserCircle } from 'lucide-vue-next'
import { pageAlertVariant, pageAlertToneClass, type PageAlert } from '../../utils/alerts'
import { useUserProfileStore } from '../../stores/userProfile'
import PanelHeading from '../../components/shared/PanelHeading.vue'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const { t } = useI18n()
const emailId = useId()
const nicknameId = useId()
const localeId = useId()

const userProfileStore = useUserProfileStore()

const profileForm = reactive({
  nickname: '',
  locale: 'zh-CN',
})
const profileFormSnapshot = ref({
  nickname: '',
  locale: 'zh-CN',
})
const profileFormDirty = computed(() => (
  profileForm.nickname !== profileFormSnapshot.value.nickname
  || profileForm.locale !== profileFormSnapshot.value.locale
))

const profileAlert = ref<PageAlert | null>(null)
const profileLoadPending = ref(false)
const profileSavePending = ref(false)
const profileFormTouched = ref(false)
let isMounted = true
let profileLoadRequestId = 0
let profileLoadPromise: Promise<boolean> | null = null
let profileEditVersion = 0
let applyingProfile = false

const applyProfileToForm = (profile: NonNullable<typeof userProfileStore.profile>) => {
  const next = {
    nickname: profile.nickname || '',
    locale: profile.locale || 'zh-CN',
  }
  applyingProfile = true
  profileForm.nickname = next.nickname
  profileForm.locale = next.locale
  profileFormSnapshot.value = next
  profileFormTouched.value = false
  applyingProfile = false
}

const retryLoadProfile = () => {
  if (profileLoadPromise) return profileLoadPromise
  const requestId = ++profileLoadRequestId
  profileLoadPending.value = true
  const request = userProfileStore.loadProfile().then((ok) => {
    if (!isMounted || requestId !== profileLoadRequestId) return ok
    if (ok && userProfileStore.profile && !profileFormDirty.value && !profileSavePending.value) {
      applyProfileToForm(userProfileStore.profile)
    }
    return ok
  }).finally(() => {
    if (isMounted && requestId === profileLoadRequestId) {
      profileLoadPending.value = false
      profileLoadPromise = null
    }
  })
  profileLoadPromise = request
  return request
}

const handleSaveProfile = async () => {
  profileAlert.value = null
  const submittedForm = {
    nickname: profileForm.nickname,
    locale: profileForm.locale,
  }
  const submittedEditVersion = profileEditVersion
  const payload = {
    nickname: profileForm.nickname.trim(),
    locale: profileForm.locale,
  }
  profileSavePending.value = true
  const ok = await userProfileStore.saveProfile(payload)
  if (!isMounted) {
    return
  }
  if (!ok) {
    profileSavePending.value = false
    profileAlert.value = {
      level: 'error',
      message: userProfileStore.profileError || t('personalCenter.common.saveFailed'),
    }
    return
  }
  // Preserve edits made while the request was in flight. If there were none,
  // accept the normalized response as the new clean form baseline.
  if (profileEditVersion === submittedEditVersion && profileForm.nickname === submittedForm.nickname && profileForm.locale === submittedForm.locale && userProfileStore.profile) {
    applyProfileToForm(userProfileStore.profile)
  }
  profileSavePending.value = false
  profileAlert.value = {
    level: 'success',
    message: t('personalCenter.profile.saveSuccess'),
  }
}

watch(
  () => userProfileStore.profile,
  (profile) => {
    if (!profile) return
    if (profileLoadPending.value || profileSavePending.value || profileFormTouched.value || profileFormDirty.value) return
    applyProfileToForm(profile)
  },
  { immediate: true }
)

watch(
  () => [profileForm.nickname, profileForm.locale],
  () => {
    if (!applyingProfile) {
      profileEditVersion += 1
      profileFormTouched.value = true
    }
  },
  { flush: 'sync' }
)

onUnmounted(() => {
  isMounted = false
  profileLoadRequestId += 1
})
</script>
