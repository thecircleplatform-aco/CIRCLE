export type VoiceRoomChromeLabels = {
  voice: string;
  video: string;
  copy: string;
  share: string;
  copied: string;
  copiedBody: string;
  leave: string;
  endRoom: string;
  endConfirm: string;
  cancel: string;
  end: string;
  actionFailed: string;
  hostAction: string;
  hostMutedYou: string;
  removed: string;
  removedBody: string;
  ended: string;
  endedBody: string;
  liveChat: string;
  showLiveChat: string;
  hideLiveChat: string;
};

export function voiceRoomChromeLabels(inviteLocaleZh?: boolean): VoiceRoomChromeLabels {
  return inviteLocaleZh
    ? {
        voice: '语音房',
        video: '视频房',
        copy: '复制链接',
        share: '分享',
        copied: '已复制',
        copiedBody: '邀请链接已复制到剪贴板。',
        leave: '离开通话',
        endRoom: '结束房间',
        endConfirm: '确定结束该房间并让所有成员退出吗？',
        cancel: '取消',
        end: '结束',
        actionFailed: '操作失败',
        hostAction: '主持人操作',
        hostMutedYou: '主持人已将你静音。',
        removed: '已移出房间',
        removedBody: '主持人已将你移出该房间。',
        ended: '房间已结束',
        endedBody: '主持人已结束该房间。',
        liveChat: 'Circle 实时聊天',
        showLiveChat: '展开聊天',
        hideLiveChat: '收起聊天',
      }
    : {
        voice: 'Voice room',
        video: 'Video room',
        copy: 'Copy link',
        share: 'Share',
        copied: 'Copied',
        copiedBody: 'Invite link copied to clipboard.',
        leave: 'Leave call',
        endRoom: 'End for everyone',
        endConfirm: 'End this room for everyone?',
        cancel: 'Cancel',
        end: 'End',
        actionFailed: 'Action failed',
        hostAction: 'Host action',
        hostMutedYou: 'The host muted your mic.',
        removed: 'Removed from room',
        removedBody: 'The host removed you from this room.',
        ended: 'Room ended',
        endedBody: 'The host ended this room.',
        liveChat: 'Circle live chat',
        showLiveChat: 'Show chat',
        hideLiveChat: 'Hide chat',
      };
}

export function normCircleUserId(s: string | null | undefined): string {
  return typeof s === 'string' ? s.trim().toLowerCase() : '';
}

export function canModerateVoiceRoom(
  selfUserId: string | null | undefined,
  hostUserId: string | null | undefined,
  signalingRoomId: string
): boolean {
  const self = normCircleUserId(selfUserId);
  const host = normCircleUserId(hostUserId);
  return Boolean(self && host && self === host && signalingRoomId && !String(signalingRoomId).startsWith('rtv:'));
}
