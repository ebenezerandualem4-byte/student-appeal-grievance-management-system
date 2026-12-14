import { categoryModel } from '../models/category.model';
import { departmentModel } from '../models/department.model';
import { ApiError } from '../utils/apiError';

export interface ReferenceItem {
  id: string;
  name: string;
  description: string | null;
}

export const referenceService = {
  async getActiveDepartments(): Promise<ReferenceItem[]> {
    return departmentModel.findManyActive();
  },

  async getActiveCategories(): Promise<ReferenceItem[]> {
    return categoryModel.findManyActive();
  },

  async assertActiveDepartment(departmentId: string): Promise<ReferenceItem> {
    const department = await departmentModel.findByIdWithStatus(departmentId);
    if (!department || !department.isActive) {
      throw new ApiError(
        400,
        'INVALID_DEPARTMENT',
        'Selected department does not exist or is inactive',
      );
    }

    return {
      id: department.id,
      name: department.name,
      description: department.description,
    };
  },

  async assertActiveCategory(categoryId: string): Promise<ReferenceItem> {
    const category = await categoryModel.findByIdWithStatus(categoryId);
    if (!category || !category.isActive) {
      throw new ApiError(
        400,
        'INVALID_CATEGORY',
        'Selected grievance category does not exist or is inactive',
      );
    }

    return {
      id: category.id,
      name: category.name,
      description: category.description,
    };
  },
};
