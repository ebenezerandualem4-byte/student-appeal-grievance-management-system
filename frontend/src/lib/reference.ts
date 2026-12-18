import { apiClient } from '@/lib/apiClient';

export interface ReferenceItem {
  id: string;
  name: string;
  description: string | null;
}

export async function listDepartments(): Promise<ReferenceItem[]> {
  const response = await apiClient<ReferenceItem[]>('/departments');
  return response.data;
}

export async function listCategories(): Promise<ReferenceItem[]> {
  const response = await apiClient<ReferenceItem[]>('/categories');
  return response.data;
}
