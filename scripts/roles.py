"""稼働中のチーフの登録名、表示名、固定ポート。会話IDは端末内で管理する。"""
CHIEFS = {
    "main": ("統合版", 8791),
    "game-design": ("ゲームデザイン", 8792),
    "performance": ("パフォーマンス", 8793),
    "graphic-design": ("グラフィックデザイン", 8794),
    "sound-design": ("サウンドデザイン", 8795),
}
ROLES = ("orchestrator", *CHIEFS)
