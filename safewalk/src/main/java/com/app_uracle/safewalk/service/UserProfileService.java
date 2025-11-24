package com.app_uracle.safewalk.service;

import com.app_uracle.safewalk.domain.GuardianInfo;
import com.app_uracle.safewalk.domain.UserProfile;
import com.app_uracle.safewalk.dto.ChangePasswordRequestDto;
import com.app_uracle.safewalk.dto.LoginRequestDto;
import com.app_uracle.safewalk.repository.GuardianInfoRepository;
import com.app_uracle.safewalk.repository.UserProfileRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserProfileService {

    private final UserProfileRepository userProfileRepository;
    private final GuardianInfoRepository guardianInfoRepository;

    @Transactional
    public UserProfile createUserProfile(UserProfile userProfile) {
        userProfile.setPhoneNumber(sanitizePhoneNumber(userProfile.getPhoneNumber()));
        userProfile.setPPhoneNumber(sanitizePhoneNumber(userProfile.getPPhoneNumber()));
        return userProfileRepository.save(userProfile);
    }

    private String sanitizePhoneNumber(String phoneNumber) {
        if (phoneNumber == null) {
            return null;
        }
        return phoneNumber.replaceAll("[^0-9]", "");
    }

    public boolean checkEmailExists(String email) {
        return userProfileRepository.existsByEmail(email);
    }

    public UserProfile login(LoginRequestDto requestDto) {
        Optional<UserProfile> optionalUser = userProfileRepository.findByEmail(requestDto.getEmail());
        if (optionalUser.isPresent()) {
            UserProfile userProfile = optionalUser.get();
            if (userProfile.getPassword().equals(requestDto.getPassword())) {
                return userProfile;
            }
        }
        return null;
    }

    @Transactional
    public void updateUserProfile(Long userId, UserProfile updatedProfile) {
        UserProfile existingProfile = userProfileRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Invalid user Id:" + userId));

        existingProfile.setName(updatedProfile.getName());
        existingProfile.setPhoneNumber(sanitizePhoneNumber(updatedProfile.getPhoneNumber()));
        existingProfile.setBirthDay(updatedProfile.getBirthDay());
        existingProfile.setAddress(updatedProfile.getAddress());
        existingProfile.setAddressDetail(updatedProfile.getAddressDetail());
        existingProfile.setBloodType(updatedProfile.getBloodType());
        existingProfile.setChronicIllness(updatedProfile.getChronicIllness());
        existingProfile.setMedicine(updatedProfile.getMedicine());
        existingProfile.setEtc(updatedProfile.getEtc());

        userProfileRepository.save(existingProfile);
    }

    public UserProfile findById(Long userId) {
        UserProfile userProfile = userProfileRepository.findById(userId).orElse(null);
        if (userProfile != null) {
            userProfile.setPhoneNumber(sanitizePhoneNumber(userProfile.getPhoneNumber()));
            userProfile.setPPhoneNumber(sanitizePhoneNumber(userProfile.getPPhoneNumber()));
            userProfile.getGuardians().forEach(guardian ->
                guardian.setPhoneNumber(sanitizePhoneNumber(guardian.getPhoneNumber()))
            );
            userProfile.getGuardians().size(); // Eagerly fetch guardians
        }
        return userProfile;
    }

    @Transactional
    public boolean changePassword(Long userId, ChangePasswordRequestDto requestDto) {
        if (!requestDto.getNewPassword().equals(requestDto.getConfirmPassword())) {
            return false;
        }

        UserProfile userProfile = userProfileRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Invalid user Id:" + userId));

        if (!userProfile.getPassword().equals(requestDto.getCurrentPassword())) {
            return false; // Current password does not match
        }

        userProfile.setPassword(requestDto.getNewPassword());
        userProfileRepository.save(userProfile);

        return true;
    }

    @Transactional
    public boolean deleteUser(Long userId, String password) {
        UserProfile userProfile = userProfileRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Invalid user Id:" + userId));

        if (!userProfile.getPassword().equals(password)) {
            return false; // Password does not match
        }

        userProfileRepository.delete(userProfile);
        return true;
    }

    @Transactional
    public void addGuardian(Long userId, GuardianInfo guardian) {
        UserProfile userProfile = userProfileRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Invalid user Id:" + userId));
        guardian.setPhoneNumber(sanitizePhoneNumber(guardian.getPhoneNumber()));
        userProfile.getGuardians().add(guardian);
        guardian.setUser(userProfile);
    }

    @Transactional
    public void deleteGuardian(Long guardianId) {
        guardianInfoRepository.deleteById(guardianId);
    }
}