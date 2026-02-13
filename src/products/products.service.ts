import { Injectable, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product } from './entities/product.entity';
import { SearchProductDto } from './dto/search-product.dto';
import { safeUnlinkByRelativePath } from '../common/utils/file.utils';

@Injectable()
export class ProductsService {
  // Inject Product Model เข้ามาใช้งาน โดยเก็บไว้ในตัวแปรชื่อ productModel
  constructor(
    @InjectModel(Product.name) private productModel: Model<Product>,
  ) { }

  private toPublicImagePath(filePath: string): string {
    const normalized = filePath.replace(/\\/g, '/'); // กัน Windows path
    // ตัด 'uploads/' หรือ './uploads/' ออกให้หมด
    return normalized
      .replace(/^\.?\/?uploads\//, '')
      .replace(/^uploads\//, '');
  }

  // --- สร้างสินค้า (Create) ---
  // async = ฟังก์ชันแบบอะซิงโครนัส เพื่อไม่ต้องรอการทำงานของ Database
  async create(dto: CreateProductDto, file?: Express.Multer.File) {
    const diskPath = file?.path?.replace(/\\/g, '/'); // เช่น uploads/products/uuid.jpg
    const imageUrl = diskPath ? this.toPublicImagePath(diskPath) : undefined; // products/uuid.jpg

    try {
      return await this.productModel.create({
        ...dto,
        ...(imageUrl ? { imageUrl } : {}),
      });
    } catch (err) {
      if (diskPath) await safeUnlinkByRelativePath(diskPath); // ลบ “disk path” เท่านั้น
      throw new InternalServerErrorException('Create product failed');
    }
  }

  // --- ดึงข้อมูลทั้งหมด (Read All) ---
  // Promise = สัญญาว่าจะคืนค่าในอนาคต (หลังจากรอการทำงานของ Database เสร็จ)
  async findAll(query: SearchProductDto): Promise<Product[]> {
    const { keyword, minPrice, maxPrice, sort } = query;
    const filters: any = {};

    if (keyword) {
      filters.name = { $regex: keyword, $options: 'i' };
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      filters.price = {};
      if (minPrice !== undefined) filters.price.$gte = minPrice;
      if (maxPrice !== undefined) filters.price.$lte = maxPrice;
    }

    let sortOrder: any = { createdAt: -1 };
    if (sort === 'price_asc') sortOrder = { price: 1 };
    if (sort === 'price_desc') sortOrder = { price: -1 };

    return this.productModel.find(filters).sort(sortOrder).exec();
  }

  // --- ดึงข้อมูลรายตัว (Read One) ---
  async findOne(id: string): Promise<Product> {
    // await รอผลลัพธ์จากการค้นหาใน Database เพื่อเก็บลงตัวแปร product ไปตรวจสอบต่อ
    const product = await this.productModel.findById(id).exec();

    // ดัก Error: ถ้าหาไม่เจอ ให้โยน Error 404 ออกไป
    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }
    return product;
  }

  // --- แก้ไขข้อมูล (Update) ---
  async update(id: string, updateProductDto: UpdateProductDto, file?: Express.Multer.File): Promise<Product> {
  // 1. หาข้อมูลสินค้าเดิมก่อนแก้ไข
  const existingProduct = await this.productModel.findById(id).exec();
  
  if (!existingProduct) {
    throw new NotFoundException(`Product with ID ${id} not found`);
  }

  const updateData: any = { ...updateProductDto };

  // 2. ถ้ามีการส่งไฟล์รูปภาพใหม่มา
  if (file) {
    const diskPath = file.path.replace(/\\/g, '/');
    const imageUrl = this.toPublicImagePath(diskPath);

    // 3. ลบรูปภาพเก่าออกจาก Disk (ถ้าสินค้าเดิมมีรูปอยู่แล้ว)
    if (existingProduct.imageUrl) {
      const oldFileDiskPath = `uploads/${existingProduct.imageUrl}`;
      await safeUnlinkByRelativePath(oldFileDiskPath); // ลบไฟล์เก่าทิ้ง
    }
    
    // ตั้งค่า imageUrl ใหม่เพื่อบันทึกลงฐานข้อมูล
    updateData.imageUrl = imageUrl;
  }

  // 4. บันทึกข้อมูลที่อัปเดต
  const updatedProduct = await this.productModel
    .findByIdAndUpdate(id, updateData, { new: true })
    .exec();

  if (!updatedProduct) {
    throw new NotFoundException(`Product with ID ${id} not found`);
  }

  return updatedProduct;
}

  // --- ลบข้อมูล (Delete) ---
  async remove(id: string): Promise<Product> {
    // 1. ค้นหาข้อมูลเดิมก่อนเพื่อตรวจสอบไฟล์
    const product = await this.productModel.findById(id).exec();

    // ป้องกัน Error: Type 'null' is not assignable
    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    // 2. ลบไฟล์รูปภาพออกจาก Server หากมีข้อมูล
    if (product.imageUrl) {
      const fileDiskPath = `uploads/${product.imageUrl}`;
      await safeUnlinkByRelativePath(fileDiskPath);
    }

    // 3. ลบข้อมูลใน Database และคืนค่าข้อมูลที่ถูกลบออกไป
    await this.productModel.findByIdAndDelete(id).exec();

    return product;
  }
}
