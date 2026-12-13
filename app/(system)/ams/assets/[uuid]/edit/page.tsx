'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AssetForm } from '@/components/ams/AssetForm';
import { amsService } from '@/services/ams.service';
import { useAppSelector } from '@/store/hooks';

export default function EditAssetPage() {
  const { uuid } = useParams<{ uuid: string }>();
  const canManage = useAppSelector((s) => s.auth.permissions).includes('ams.asset.manage');
  const { data: asset, isLoading, isError } = useQuery({ queryKey: ['ams', 'asset', uuid], queryFn: () => amsService.getAsset(uuid) });

  if (!canManage) return <p className="p-3 text-sm text-gray-600">You do not have permission to edit assets.</p>;
  if (isLoading) return <p className="p-3 text-sm text-gray-500">Loading…</p>;
  if (isError || !asset) return <p className="p-3 text-sm text-red-700">Could not load this asset.</p>;

  return <AssetForm mode="edit" asset={asset} />;
}
