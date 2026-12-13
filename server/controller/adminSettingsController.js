import prisma from '../helpers/prisma.js';

// ============================================
// Admin Settings Controller
// CRUD operations for School, Faculty, Department hierarchy
// ============================================

/**
 * Create a new school
 */
const createSchool = async (req, res) => {
    try {
        const { name, code } = req.body;

        if (!name || !code) {
            return res.status(400).json({ error: "Name and code are required" });
        }

        // Check if school with same name or code already exists
        const existingSchool = await prisma.school.findFirst({
            where: {
                OR: [
                    { name: { equals: name, mode: 'insensitive' } },
                    { code: { equals: code.toUpperCase() } }
                ]
            }
        });

        if (existingSchool) {
            return res.status(409).json({ error: "School with this name or code already exists" });
        }

        const newSchool = await prisma.school.create({
            data: {
                name,
                code: code.toUpperCase()
            },
            include: {
                faculties: true
            }
        });

        return res.status(201).json(newSchool);
    } catch (error) {
        console.error('Error creating school:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Get all schools with their faculties and departments
 */
const getAllSchools = async (req, res) => {
    try {
        const schools = await prisma.school.findMany({
            include: {
                faculties: {
                    include: {
                        departments: true
                    }
                },
                _count: {
                    select: { users: true }
                }
            },
            orderBy: { name: 'asc' }
        });

        return res.status(200).json(schools);
    } catch (error) {
        console.error('Error fetching schools:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Get a single school by ID with full hierarchy
 */
const getSchoolById = async (req, res) => {
    try {
        const { id } = req.params;

        const school = await prisma.school.findUnique({
            where: { id },
            include: {
                faculties: {
                    include: {
                        departments: true
                    }
                },
                users: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        role: true
                    }
                }
            }
        });

        if (!school) {
            return res.status(404).json({ error: "School not found" });
        }

        return res.status(200).json(school);
    } catch (error) {
        console.error('Error fetching school:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Update a school
 */
const updateSchool = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, code } = req.body;

        if (!name || !code) {
            return res.status(400).json({ error: "Name and code are required" });
        }

        const updatedSchool = await prisma.school.update({
            where: { id },
            data: {
                name,
                code: code.toUpperCase()
            },
            include: {
                faculties: true
            }
        });

        return res.status(200).json(updatedSchool);
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({ error: "School not found" });
        }
        console.error('Error updating school:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Delete a school (cascades to faculties and departments)
 */
const deleteSchool = async (req, res) => {
    try {
        const { id } = req.params;

        // Check if school has users assigned
        const userCount = await prisma.user.count({
            where: { schoolId: id }
        });

        if (userCount > 0) {
            return res.status(409).json({ 
                error: "Cannot delete school with assigned users",
                userCount 
            });
        }

        await prisma.school.delete({
            where: { id }
        });

        return res.status(200).json({ message: "School deleted successfully" });
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({ error: "School not found" });
        }
        console.error('Error deleting school:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Create a new faculty under a school
 */
const createFaculty = async (req, res) => {
    try {
        const { name, code, schoolId } = req.body;

        if (!name || !code || !schoolId) {
            return res.status(400).json({ error: "Name, code, and schoolId are required" });
        }

        // Verify school exists
        const school = await prisma.school.findUnique({ where: { id: schoolId } });
        if (!school) {
            return res.status(404).json({ error: "School not found" });
        }

        // Check for duplicate faculty name within the same school
        const existingFaculty = await prisma.faculty.findFirst({
            where: {
                OR: [
                    { name: { equals: name, mode: 'insensitive' } },
                    { code: { equals: code.toUpperCase() } }
                ],
                schoolId
            }
        });

        if (existingFaculty) {
            return res.status(409).json({ error: "Faculty with this name or code already exists in this school" });
        }

        const newFaculty = await prisma.faculty.create({
            data: {
                name,
                code: code.toUpperCase(),
                schoolId
            },
            include: {
                departments: true,
                school: true
            }
        });

        return res.status(201).json(newFaculty);
    } catch (error) {
        console.error('Error creating faculty:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Get all faculties for a school
 */
const getFacultiesBySchool = async (req, res) => {
    try {
        const { schoolId } = req.params;

        const faculties = await prisma.faculty.findMany({
            where: { schoolId },
            include: {
                departments: true,
                _count: { select: { users: true } }
            },
            orderBy: { name: 'asc' }
        });

        return res.status(200).json(faculties);
    } catch (error) {
        console.error('Error fetching faculties:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Update a faculty
 */
const updateFaculty = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, code, schoolId } = req.body;

        if (!name || !code) {
            return res.status(400).json({ error: "Name and code are required" });
        }

        const updateData = {
            name,
            code: code.toUpperCase()
        };

        if (schoolId) {
            // Verify new school exists before updating
            const school = await prisma.school.findUnique({ where: { id: schoolId } });
            if (!school) {
                return res.status(404).json({ error: "School not found" });
            }
            updateData.schoolId = schoolId;
        }

        const updatedFaculty = await prisma.faculty.update({
            where: { id },
            data: updateData,
            include: {
                departments: true,
                school: true
            }
        });

        return res.status(200).json(updatedFaculty);
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({ error: "Faculty not found" });
        }
        console.error('Error updating faculty:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Delete a faculty (cascades to departments)
 */
const deleteFaculty = async (req, res) => {
    try {
        const { id } = req.params;

        // Check if faculty has users assigned
        const userCount = await prisma.user.count({
            where: { facultyId: id }
        });

        if (userCount > 0) {
            return res.status(409).json({ 
                error: "Cannot delete faculty with assigned users",
                userCount 
            });
        }

        await prisma.faculty.delete({
            where: { id }
        });

        return res.status(200).json({ message: "Faculty deleted successfully" });
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({ error: "Faculty not found" });
        }
        console.error('Error deleting faculty:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Create a new department under a faculty
 */
const createDepartment = async (req, res) => {
    try {
        const { name, code, facultyId } = req.body;

        if (!name || !code || !facultyId) {
            return res.status(400).json({ error: "Name, code, and facultyId are required" });
        }

        // Verify faculty exists
        const faculty = await prisma.faculty.findUnique({ where: { id: facultyId } });
        if (!faculty) {
            return res.status(404).json({ error: "Faculty not found" });
        }

        // Check for duplicate department name within the same faculty
        const existingDept = await prisma.department.findFirst({
            where: {
                OR: [
                    { name: { equals: name, mode: 'insensitive' } },
                    { code: { equals: code.toUpperCase() } }
                ],
                facultyId
            }
        });

        if (existingDept) {
            return res.status(409).json({ error: "Department with this name or code already exists in this faculty" });
        }

        const newDept = await prisma.department.create({
            data: {
                name,
                code: code.toUpperCase(),
                facultyId
            },
            include: {
                faculty: {
                    include: { school: true }
                }
            }
        });

        return res.status(201).json(newDept);
    } catch (error) {
        console.error('Error creating department:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Get all departments for a faculty
 */
const getDepartmentsByFaculty = async (req, res) => {
    try {
        const { facultyId } = req.params;

        const departments = await prisma.department.findMany({
            where: { facultyId },
            include: {
                _count: { select: { users: true } }
            },
            orderBy: { name: 'asc' }
        });

        return res.status(200).json(departments);
    } catch (error) {
        console.error('Error fetching departments:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Update a department
 */
const updateDepartment = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, code, facultyId } = req.body;

        if (!name || !code) {
            return res.status(400).json({ error: "Name and code are required" });
        }

        const updateData = {
            name,
            code: code.toUpperCase()
        };

        if (facultyId) {
            // Verify new faculty exists before updating
            const faculty = await prisma.faculty.findUnique({ where: { id: facultyId } });
            if (!faculty) {
                return res.status(404).json({ error: "Faculty not found" });
            }
            updateData.facultyId = facultyId;
        }

        const updatedDept = await prisma.department.update({
            where: { id },
            data: updateData,
            include: {
                faculty: {
                    include: { school: true }
                }
            }
        });

        return res.status(200).json(updatedDept);
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({ error: "Department not found" });
        }
        console.error('Error updating department:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Delete a department
 */
const deleteDepartment = async (req, res) => {
    try {
        const { id } = req.params;

        // Check if department has users assigned
        const userCount = await prisma.user.count({
            where: { departmentId: id }
        });

        if (userCount > 0) {
            return res.status(409).json({ 
                error: "Cannot delete department with assigned users",
                userCount 
            });
        }

        await prisma.department.delete({
            where: { id }
        });

        return res.status(200).json({ message: "Department deleted successfully" });
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({ error: "Department not found" });
        }
        console.error('Error deleting department:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Get all faculties (across all schools) with their school info
 */
const getAllFaculties = async (req, res) => {
    try {
        const faculties = await prisma.faculty.findMany({
            include: {
                departments: true,
                school: true,
                _count: { select: { users: true } }
            },
            orderBy: { name: 'asc' }
        });

        return res.status(200).json(faculties);
    } catch (error) {
        console.error('Error fetching all faculties:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Get all departments (across all faculties) with full hierarchy info
 */
const getAllDepartments = async (req, res) => {
    try {
        const departments = await prisma.department.findMany({
            include: {
                faculty: {
                    include: { school: true }
                },
                _count: { select: { users: true } }
            },
            orderBy: { name: 'asc' }
        });

        return res.status(200).json(departments);
    } catch (error) {
        console.error('Error fetching all departments:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

/**
 * Get cascade options for registration form:
 * Returns schools with their faculties and departments nested
 */
const getRegistrationCascade = async (req, res) => {
    try {
        // Fetch schools with faculties and departments
        const schools = await prisma.school.findMany({
            include: {
                faculties: {
                    include: {
                        departments: true
                    }
                }
            },
            orderBy: { name: 'asc' }  // orderBy goes at query level, not inside include
        });

        // Sort faculties and departments in JavaScript (Prisma MongoDB doesn't support nested orderBy)
        const sortedSchools = schools.map(school => ({
            ...school,
            faculties: school.faculties?.sort((a, b) => (a.name || '').localeCompare(b.name || ''))
                .map(faculty => ({
                    ...faculty,
                    departments: faculty.departments?.sort((a, b) => (a.name || '').localeCompare(b.name || '')) || []
                })) || []
        }));

        return res.status(200).json(sortedSchools);
    } catch (error) {
        console.error('Error fetching registration cascade:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

export default {
    // School CRUD
    createSchool,
    getAllSchools,
    getSchoolById,
    updateSchool,
    deleteSchool,
    
    // Faculty CRUD
    createFaculty,
    getFacultiesBySchool,
    getAllFaculties,
    updateFaculty,
    deleteFaculty,
    
    // Department CRUD
    createDepartment,
    getDepartmentsByFaculty,
    getAllDepartments,
    updateDepartment,
    deleteDepartment,
    
    // Special endpoints
    getRegistrationCascade
};
